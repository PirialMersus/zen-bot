// src/handlers/pointerSearch.js
import { randomUUID } from 'node:crypto';
import { Markup } from 'telegraf';
import { getTexts } from '../constants/texts.js';
import { getUiVariants } from '../constants/ui.js';
import { resolveUserLanguage } from '../middlewares/activity.js';
import { mainKeyboard } from '../keyboard/main.js';
import { buildPointerInlineKeyboard } from '../keyboard/pointers.js';
import { formatPointerText } from '../utils/pointerText.js';
import { isNavigationButton } from '../utils/navigation.js';
import { clearConflictingInputModes, hasConflictingBirthdayInput } from '../utils/inputModes.js';
import { suppressExpectedError } from '../utils/logger.js';
import {
  countPointersByText,
  findPointersByText,
  isPointerInFavorites
} from '../services/pointers.js';

const sendSearchCards = async (ctx, pointers, language) => {
  for (const singlePointerRecord of pointers) {
    const formattedPointerMessage = formatPointerText(singlePointerRecord);
    ctx.session.lastPointerText = singlePointerRecord.text;
    ctx.session.lastPointerId = String(singlePointerRecord._id);

    const isFavorite = await isPointerInFavorites(ctx.from?.id, singlePointerRecord._id);

    await ctx.reply(
      formattedPointerMessage,
      buildPointerInlineKeyboard({
        pointerId: singlePointerRecord._id,
        isFavorite,
        mode: 'random',
        language
      })
    );
  }
};

const offerNextPage = async (ctx, state, texts) => {
  state.pageToken = randomUUID();
  await ctx.reply(
    texts.SEARCH.PAGINATION_STATUS(state.total, state.offset),
    Markup.inlineKeyboard([
      [
        Markup.button.callback(
          texts.SEARCH.MORE_BUTTON(state.total - state.offset),
          'search:more:' + state.pageToken
        )
      ]
    ])
  );
};

export const executePointersSearch = async (ctx, searchPhrase, targetLanguage) => {
  ctx.session ??= {};
  clearConflictingInputModes(ctx, 'isWaitingForSearchQuery');
  delete ctx.session.searchState;
  const portionSizeLimit = 5;
  const texts = getTexts(targetLanguage);

  const [totalFoundCount, foundPointersList] = await Promise.all([
    countPointersByText(searchPhrase, targetLanguage),
    findPointersByText(searchPhrase, targetLanguage, portionSizeLimit, 0)
  ]);

  if (totalFoundCount === 0 || foundPointersList.length === 0) {
    ctx.session ??= {};
    const normalizedQuery = searchPhrase.trim().toLowerCase();
    const isRepeatedFailedQuery = ctx.session.lastFailedSearchQuery === normalizedQuery;
    ctx.session.isWaitingForSearchQuery = true;
    ctx.session.searchLanguage = targetLanguage;
    ctx.session.lastFailedSearchQuery = normalizedQuery;

    const notFoundMessage = isRepeatedFailedQuery
      ? texts.SEARCH.NOT_FOUND_REPEAT(searchPhrase, targetLanguage)
      : texts.SEARCH.NOT_FOUND(searchPhrase, targetLanguage);

    await ctx.reply(
      notFoundMessage,
      Markup.inlineKeyboard([[Markup.button.callback(texts.SEARCH.CANCEL_BUTTON, 'search:cancel')]])
    );
    return true;
  }

  ctx.session ??= {};
  ctx.session.isWaitingForSearchQuery = false;
  ctx.session.searchLanguage = null;
  ctx.session.lastFailedSearchQuery = null;

  await sendSearchCards(ctx, foundPointersList, targetLanguage);

  if (totalFoundCount > foundPointersList.length) {
    ctx.session.searchState = {
      query: searchPhrase,
      language: targetLanguage,
      offset: foundPointersList.length,
      total: totalFoundCount
    };

    await offerNextPage(ctx, ctx.session.searchState, texts);
  }

  return true;
};

export const handleSearchPointers = async (ctx) => {
  ctx.session ??= {};
  clearConflictingInputModes(ctx, 'isWaitingForSearchQuery');
  delete ctx.session.searchState;

  const rawIncomingMessageText = getUiVariants('POINTER_SEARCH').includes(ctx.message?.text)
    ? ''
    : ctx.message?.text || '';
  const trimmedLowerCasedText = rawIncomingMessageText.trim().toLowerCase();

  let targetPointerLanguage = await resolveUserLanguage(ctx);
  const languageModifierMatch = trimmedLowerCasedText.match(/(?:^|\s|_)(en|ru|uk|es)(?:\s|$)/i);
  if (languageModifierMatch) {
    targetPointerLanguage = languageModifierMatch[1].toLowerCase();
  }

  let extractedSearchPhrase = rawIncomingMessageText
    .replace(/^\/(?:find|search|f)(?:_(?:en|ru|uk|es))?(?:\s+|$)/i, '')
    .trim();

  extractedSearchPhrase = extractedSearchPhrase
    .replace(/^(?:en|ru|uk|es)\s+/i, '')
    .replace(/\s+(?:en|ru|uk|es)$/i, '')
    .trim();

  const texts = getTexts(targetPointerLanguage);

  if (!extractedSearchPhrase) {
    ctx.session ??= {};
    ctx.session.isWaitingForSearchQuery = true;
    ctx.session.searchLanguage = targetPointerLanguage;
    ctx.session.lastFailedSearchQuery = null;
    await ctx.reply(texts.SEARCH.HINT);
    return true;
  }

  ctx.session ??= {};
  ctx.session.lastFailedSearchQuery = null;

  return executePointersSearch(ctx, extractedSearchPhrase, targetPointerLanguage);
};

export const handleSearchQueryInput = async (ctx) => {
  if (!ctx.session?.isWaitingForSearchQuery) return false;
  if (hasConflictingBirthdayInput(ctx)) {
    ctx.session.isWaitingForSearchQuery = false;
    ctx.session.searchLanguage = null;
    ctx.session.lastFailedSearchQuery = null;
    return false;
  }

  const rawInputText = ctx.message?.text?.trim() || '';
  if (!rawInputText) return false;

  if (rawInputText.startsWith('/') || isNavigationButton(rawInputText)) {
    ctx.session.isWaitingForSearchQuery = false;
    ctx.session.searchLanguage = null;
    ctx.session.lastFailedSearchQuery = null;
    return false;
  }

  const targetLanguage = ctx.session.searchLanguage || (await resolveUserLanguage(ctx));

  return executePointersSearch(ctx, rawInputText, targetLanguage);
};

export const handleCancelSearch = async (ctx) => {
  ctx.session ??= {};
  delete ctx.session.searchState;
  ctx.session.isWaitingForSearchQuery = false;
  ctx.session.searchLanguage = null;
  ctx.session.lastFailedSearchQuery = null;

  if (ctx.callbackQuery) {
    await ctx.answerCbQuery().catch(suppressExpectedError);
    await ctx.deleteMessage().catch(suppressExpectedError);
  }

  const userLanguage = await resolveUserLanguage(ctx);
  const texts = getTexts(userLanguage);
  await ctx.reply(texts.SEARCH.CANCELLED, mainKeyboard(ctx, userLanguage));
};

export const handleSearchMorePointers = async (ctx) => {
  const searchState = ctx.session?.searchState;
  const userLanguage = await resolveUserLanguage(ctx);
  const texts = getTexts(searchState?.language || userLanguage);

  const pageToken = ctx.callbackQuery?.data?.split(':')[2];
  if (!searchState?.query || !pageToken || pageToken !== searchState.pageToken) {
    await ctx
      .answerCbQuery(texts.SEARCH.EXPIRED_SESSION, { show_alert: true })
      .catch(suppressExpectedError);
    return;
  }

  delete searchState.pageToken;
  await ctx.answerCbQuery().catch(suppressExpectedError);

  const portionSizeLimit = 5;
  const nextPointers = await findPointersByText(
    searchState.query,
    searchState.language,
    portionSizeLimit,
    searchState.offset
  );

  if (nextPointers.length === 0) {
    await ctx
      .editMessageText(texts.SEARCH.ALL_SHOWN(searchState.total))
      .catch(suppressExpectedError);
    delete ctx.session.searchState;
    return;
  }

  await ctx.editMessageReplyMarkup().catch(suppressExpectedError);

  await sendSearchCards(ctx, nextPointers, searchState.language);

  searchState.offset += nextPointers.length;

  if (searchState.offset < searchState.total) {
    await offerNextPage(ctx, searchState, texts);
  } else {
    await ctx.reply(texts.SEARCH.ALL_SHOWN(searchState.total));
    delete ctx.session.searchState;
  }
};
