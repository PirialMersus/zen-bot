import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../src/storage/db.js';
import { Pointer, PointerEn, PointerUk, PointerEs } from '../src/models/Pointer.js';

await connectDB();
for (const [name, Model] of [['ru', Pointer], ['en', PointerEn], ['uk', PointerUk], ['es', PointerEs]]) {
  const total = await Model.countDocuments({});
  const active = await Model.countDocuments({ isActive: true });
  const maxNum = await Model.findOne({ isActive: true }).sort({ number: -1 }).select('number').lean();
  console.log(`${name}: total=${total} active=${active} maxActiveNumber=${maxNum ? maxNum.number : 'none'}`);
}
await disconnectDB();
console.log('read-only probe done, db=', mongoose.connection.name);
