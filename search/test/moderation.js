/**
 * Izohlar moderatsiyasi testi.
 *
 * Ishga tushirish:  node test/moderation.js
 *
 * Bu test bazaga HECH NARSA YOZMAYDI. Eng jimgina xato — hujjat shakli va
 * maydon TURLARI — do'kon backend'i yozgan haqiqiy bildirishnomalar va
 * javoblar bilan solishtiriladi. Eshiklarning chegaralari esa bazaga
 * so'rov ketmasdan oldin ishlaydigan tekshiruvlar orqali sinaladi.
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
if (!process.env.MONGO_URI) {
  try {
    const require = createRequire(import.meta.url);
    const eco = require(path.join(ROOT, 'ecosystem.config.cjs'));
    const env = eco.apps.find((a) => a.name === 'NarxRadar')?.env || {};
    for (const [k, v] of Object.entries(env)) process.env[k] ??= String(v);
  } catch {}
}

const { ObjectId } = await import('mongodb');
const { getDb, closeMongo, commentModerator, commentRemover, mongoStatus, __readonlyGuard } = await import('../src/mongo.js');
const { listModeration, removedRows, __test } = await import('../src/moderation.js');
const { CONFIG } = await import('../src/config.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name}${extra ? ` — ${extra}` : ''}`); }
};
const throws = async (name, fn, re) => {
  try { await fn(); ok(name, false, 'xato kutilgandi'); }
  catch (e) { ok(name, re.test(e.message), e.message); }
};
const typeOf = (v) => v === null ? 'null' : v instanceof ObjectId ? 'objectId'
  : v instanceof Date ? 'date' : Array.isArray(v) ? 'array' : typeof v;
const shape = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== '_id').map(([k, v]) => [k, typeOf(v)]));
const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

console.log('\n── Toza funksiyalar');
const { cleanReply, buildNotificationDoc } = __test;
ok('javob: chetdagi bo\'shliq olinadi', cleanReply('  salom  ') === 'salom');
ok('javob: qator tashlash saqlanadi', cleanReply('a\r\nb') === 'a\nb');
ok('javob: 3+ bo\'sh qator 1 taga', cleanReply('a\n\n\n\nb') === 'a\n\nb');

console.log('\n── Qulf');
const allow = __readonlyGuard.WRITE_ALLOW.map((r) => r.id);
ok('moderate eshigi ro\'yxatda', allow.includes('moderate'));
ok('comment-delete eshigi ro\'yxatda', allow.includes('comment-delete'));
ok('notification eshigi ro\'yxatda', allow.includes('notification'));
ok('moderate faqat 4 maydon',
  same(Object.fromEntries(__readonlyGuard.WRITE_ALLOW.find((r) => r.id === 'moderate').fields.map((f) => [f, 1])),
       { is_verified: 1, reply: 1, repliedAt: 1, repliedBy: 1 }));
ok('qulf yopiq', __readonlyGuard.isLocked());
ok('health: istisnolar ko\'rinadi', mongoStatus().readonly.exceptions.some((x) => x.startsWith('comments.deleteOne')));

const db = await getDb();
await throws('generik deleteOne hamon taqiqlangan', () => db.collection('comments').deleteOne({ _id: new ObjectId() }), /qulfi/);
await throws('generik updateOne hamon taqiqlangan', () => db.collection('comments').updateOne({}, { $set: { content: 'x' } }), /qulfi/);
await throws('notifications.deleteMany taqiqlangan', () => db.collection('notifications').deleteMany({}), /qulfi/);

const mod = await commentModerator();
await throws('approve: satr id rad etiladi', () => mod.approve('6aba716d7a93d8c02d3067e4'), /ObjectId/);
await throws('setReply: bo\'sh javob rad etiladi', () => mod.setReply(new ObjectId(), { reply: '  ', repliedAt: new Date(), repliedBy: new ObjectId() }), /bo'sh/);
await throws('setReply: repliedBy satr rad etiladi', () => mod.setReply(new ObjectId(), { reply: 'x', repliedAt: new Date(), repliedBy: 'abc' }), /ObjectId/);
await throws('setReply: yarim tozalash rad etiladi', () => mod.setReply(new ObjectId(), { reply: null, repliedAt: new Date(), repliedBy: null }), /null/);
const rm = await commentRemover();
await throws('remove: satr id rad etiladi', () => rm.remove('x'), /ObjectId/);

console.log('\n── Hujjat shakli bazadagi haqiqiy hujjatlar bilan');
const realApproved = await db.collection('notifications').findOne({ 'data.event': 'comment_approved' }, { sort: { _id: -1 } });
const realReplied = await db.collection('notifications').findOne({ 'data.event': 'comment_replied' }, { sort: { _id: -1 } });
const comment = await db.collection('comments').findOne({ _id: new ObjectId(realReplied.data.commentId) });

const mineA = buildNotificationDoc('approved', { comment: { ...comment, _id: new ObjectId(realApproved.data.commentId), user_id: realApproved.recipientIds[0], product_id: realApproved.data.productId }, productTitle: realApproved.data.productTitle });
ok('tasdiq: maydon turlari bir xil', same(shape(mineA), shape(realApproved)), JSON.stringify([shape(mineA), shape(realApproved)]));
ok('tasdiq: data turlari bir xil', same(shape(mineA.data), shape(realApproved.data)));
ok('tasdiq: sarlavha va matn aynan', mineA.title === realApproved.title && mineA.body === realApproved.body, mineA.body);
ok('tasdiq: type = success', mineA.type === realApproved.type);

const mineR = buildNotificationDoc('replied', { comment, productTitle: realReplied.data.productTitle, reply: realReplied.data.reply });
ok('javob: maydon turlari bir xil', same(shape(mineR), shape(realReplied)));
ok('javob: data turlari bir xil', same(shape(mineR.data), shape(realReplied.data)));
ok('javob: matn 120 belgida kesiladi (aynan)', mineR.body === realReplied.body, `${mineR.body.length} / ${realReplied.body.length}`);
ok('javob: sotuvchi nomi', mineR.data.sellerName === realReplied.data.sellerName);

const lastReplied = await db.collection('comments').findOne({ repliedBy: { $type: 'objectId' } }, { sort: { repliedAt: -1 } });
ok('repliedBy — sozlamadagi admin bilan bir xil', String(lastReplied.repliedBy) === CONFIG.moderation.actorId);
const actor = await db.collection('users').findOne({ _id: new ObjectId(CONFIG.moderation.actorId) }, { projection: { role: 1 } });
ok('admin hisobi bazada bor va super_admin', actor?.role === 'super_admin');

console.log('\n── Ro\'yxat (o\'qish)');
const m = await listModeration({ tab: 'wait' });
ok('navbat hisoblagichlari', m.counts.all > 0 && m.counts.wait === m.data.total, JSON.stringify(m.counts));
ok('navbatda faqat kutayotganlar', m.data.rows.every((r) => r.status === 'wait'));
ok('navbat: eskisi tepada', m.data.rows.length < 2 || new Date(m.data.rows[0].createdAt) <= new Date(m.data.rows[1].createdAt));
const u = await listModeration({ tab: 'unanswered' });
ok('javobsiz: tasdiqlangan va javobsiz', u.data.rows.every((r) => r.status === 'checked' && !r.reply));
ok('o\'chirilganlar ro\'yxati o\'qiladi', Array.isArray(removedRows()));

await closeMongo();
console.log(`\n${pass} ta o'tdi, ${fail} ta yiqildi\n`);
process.exit(fail ? 1 : 0);
