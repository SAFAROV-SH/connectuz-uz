import { Router } from 'express';
import { q, one } from '../lib/db.js';
import { auth, wrap } from '../lib/auth.js';
import {
  isAdmin, isDirector, taskScope, teamScope, annScope, holders,
  canExpenses, canCourier, canCourierAdmin, canSalary, canIpad,
} from '../lib/perm.js';
import { MEMBERS_OF } from '../lib/depts.js';
import { roomScope } from '../lib/chat.js';
import { OPEN, OVERDUE, FOCUS, IN_PROGRESS, DONE, DONE_TODAY, cnt } from '../lib/stats.js';

const r = Router();
r.use(auth);

/**
 * Bosh sahifadagi to'rtta karta:
 *   today       — hozir e'tibor talab qiladigan yopilmagan vazifalar (FOCUS)
 *   overdue     — shulardan muddati o'tib ketganlari (today ichidagi qism)
 *   in_progress — «Jarayonda» va «Tekshiruvda» holatidagilar
 *   done_today  — bugun yopilganlar
 * Bajarilgan vazifa `today` ga hech qachon qo'shilmaydi.
 */
const statsFor = async (whereUser, params) => {
  const row = await one(
    `SELECT
       ${cnt(FOCUS())}       AS today,
       ${cnt(OVERDUE())}     AS overdue,
       ${cnt(IN_PROGRESS())} AS in_progress,
       ${cnt(DONE_TODAY())}  AS done_today,
       ${cnt(OPEN())}        AS active,
       ${cnt(DONE())}        AS done_total,
       COUNT(t.id)           AS total
     FROM tasks t WHERE ${whereUser}`, params);
  return Object.fromEntries(Object.entries(row || {}).map(([k, v]) => [k, Number(v) || 0]));
};

r.get('/', wrap(async (req, res) => {
  const me = req.user;
  const mine = await statsFor('t.assignee_id = ?', [me.id]);

  // Ro'yxat aynan `mine.today` bilan bir xil to'plam — kechikkanlar tepada turadi
  const myTasks = await q(
    `SELECT t.*, c.full_name AS creator_name, a.full_name AS assignee_name, a.avatar AS assignee_avatar,
      (SELECT COUNT(*) FROM task_comments tc WHERE tc.task_id = t.id) AS comments_count,
      (SELECT COUNT(*) FROM task_files tf WHERE tf.task_id = t.id) AS files_count
     FROM tasks t LEFT JOIN users c ON c.id = t.creator_id LEFT JOIN users a ON a.id = t.assignee_id
     WHERE t.assignee_id = ? AND ${FOCUS()}
     ORDER BY ${OVERDUE()} DESC, FIELD(t.priority,'muhim','orta','past'), t.deadline IS NULL, t.deadline
     LIMIT 30`, [me.id]);

  const ann = annScope(me);
  const announcements = await q(
    `SELECT a.*, u.full_name AS author_name, d.name AS department_name
     FROM announcements a
     LEFT JOIN users u ON u.id = a.author_id
     LEFT JOIN departments d ON d.id = a.department_id
     ${ann.sql === '1=1' ? '' : `WHERE ${ann.sql}`}
     ORDER BY a.important DESC, a.created_at DESC LIMIT 3`,
    ann.sql === '1=1' ? [] : ann.params);

  const warnings = await q(
    `SELECT w.*, ad.full_name AS admin_name FROM warnings w LEFT JOIN users ad ON ad.id = w.admin_id
     WHERE w.user_id = ? ORDER BY w.warn_date DESC LIMIT 5`, [me.id]);

  const payload = { mine, myTasks, announcements, warnings };

  // Bo'lim boshlig'i: o'z bo'limi kesimidagi raqamlar, a'zolar va so'nggi harakat
  if (isDirector(me)) {
    const ids = holders(me.led);
    // Admin a'zo boshliqqa bo'ysunmaydi — uning vazifalari bu kesimga kirmaydi.
    // Xodim bir nechta bo'limda tursa, boshliq uni O'Z bo'limi kesimida ko'radi.
    const inDept = `t.assignee_id IN (${MEMBERS_OF(ids)})`;
    payload.team = await statsFor(inDept, [...me.led]);
    payload.staff = await q(
      `SELECT u.id, u.full_name, u.position, u.avatar, u.status, (u.id = ?) AS is_director,
        ${cnt(OPEN())}    AS active,
        ${cnt(DONE())}    AS done,
        ${cnt(OVERDUE())} AS overdue
       FROM users u LEFT JOIN tasks t ON t.assignee_id = u.id
       WHERE u.id IN (${MEMBERS_OF(ids)}) GROUP BY u.id
       ORDER BY overdue DESC, active DESC LIMIT 24`, [me.id, ...me.led]);
    payload.staff = payload.staff.map((s) => ({
      ...s, is_director: !!+s.is_director, active: +s.active || 0, done: +s.done || 0, overdue: +s.overdue || 0,
    }));
    payload.recent = await q(
      `SELECT t.*, a.full_name AS assignee_name, a.avatar AS assignee_avatar
       FROM tasks t LEFT JOIN users a ON a.id = t.assignee_id
       WHERE ${inDept} ORDER BY t.updated_at DESC LIMIT 8`, [...me.led]);
    payload.departments = await q(
      `SELECT id, name, description FROM departments WHERE id IN (${ids}) ORDER BY name`, [...me.led]);
    payload.staffCount = payload.staff.length;
  }

  if (isAdmin(me)) {
    payload.company = await statsFor('1=1', []);
    payload.staff = await q(
      `SELECT u.id, u.full_name, u.position, u.avatar, u.status,
        (SELECT GROUP_CONCAT(dd.name ORDER BY dd.name SEPARATOR ', ')
           FROM user_departments ud JOIN departments dd ON dd.id = ud.department_id
          WHERE ud.user_id = u.id) AS department_names,
        ${cnt(OPEN())}    AS active,
        ${cnt(DONE())}    AS done,
        ${cnt(OVERDUE())} AS overdue
       FROM users u
       LEFT JOIN tasks t ON t.assignee_id = u.id
       WHERE u.role = 'xodim' GROUP BY u.id ORDER BY overdue DESC, active DESC LIMIT 12`);
    payload.staff = payload.staff.map((s) => ({ ...s, active: +s.active || 0, done: +s.done || 0, overdue: +s.overdue || 0 }));
    payload.recent = await q(
      `SELECT t.*, a.full_name AS assignee_name, a.avatar AS assignee_avatar
       FROM tasks t LEFT JOIN users a ON a.id = t.assignee_id ORDER BY t.updated_at DESC LIMIT 8`);
    const [{ c: staffCount }] = await q("SELECT COUNT(*) c FROM users WHERE role = 'xodim'");
    payload.staffCount = Number(staffCount);
    payload.departments = await q(
      `SELECT d.id, d.name, u.full_name AS director_name,
         (SELECT COUNT(*) FROM user_departments ud WHERE ud.department_id = d.id) AS members_count
       FROM departments d LEFT JOIN users u ON u.id = d.director_id ORDER BY d.name`);
    payload.departments = payload.departments.map((d) => ({ ...d, members_count: +d.members_count || 0 }));
  }
  res.json(payload);
}));

// Yengil "o'zgarish belgisi" — brauzer shu manzilni qisqa oraliqda so'rab turadi va
// faqat belgi o'zgarganda haqiqiy ma'lumotni qayta yuklaydi (sahifani yangilash shart emas).
r.get('/sync', wrap(async (req, res) => {
  const me = req.user;
  const admin = isAdmin(me);
  const P = [];

  // Har bir bo'lim uchun ko'rinish chegarasi — xodim, boshliq va admin uchun har xil.
  // Shart va parametrlar bir xil tartibda qo'shilishi shart, shuning uchun
  // fragment tuzilganda parametr darhol P ga tushadi.
  const task = (t = 't') => {
    const { sql, params } = taskScope(me, t);
    if (sql === '1=1') return '';
    P.push(...params);
    return ` AND ${sql}`;
  };
  const mine = () => { if (canSalary(me)) return ''; P.push(me.id); return ' WHERE user_id = ?'; };
  // Ogohlantirishlar: xodim — o'ziniki, boshliq — o'zi va bo'limi a'zolariniki
  const warned = () => {
    const { sql, params } = teamScope(me, 'user_id');
    if (sql === '1=1') return '';
    P.push(...params);
    return ` WHERE ${sql}`;
  };
  const ann = (a = 'a') => {
    const { sql, params } = annScope(me, a);
    if (sql === '1=1') return '';
    P.push(...params);
    return sql;
  };
  // Chat xonalari — umumiy va xodim a'zo bo'lgan bo'limlarniki (admin — hammasi)
  const rooms = (a = 'r') => {
    const { sql, params } = roomScope(me, a);
    if (sql === '1=1') return '1=1';
    P.push(...params);
    return sql;
  };

  // Kuryer balansi — buxgalter hammasini, kuryer faqat o'zinikini kuzatadi
  const courierRev = () => {
    if (!canCourier(me)) return "'0'";
    const own = !canCourierAdmin(me);
    if (own) P.push(me.id);
    return `(SELECT CONCAT(COUNT(*), '.', COALESCE(MAX(id), 0), '.', COALESCE(SUM(amount), 0), '.',
      (SELECT CONCAT(COUNT(*), '-', COALESCE(MAX(id), 0)) FROM partners))
      FROM courier_entries${own ? ' WHERE courier_id = ?' : ''})`;
  };

  const parts = [];
  parts.push(`(SELECT CONCAT(COUNT(*), '.', COALESCE(UNIX_TIMESTAMP(MAX(t.updated_at)), 0)) FROM tasks t WHERE 1${task()}) AS tasks`);
  parts.push(`(SELECT CONCAT(COUNT(*), '.', COALESCE(MAX(c.id), 0)) FROM task_comments c JOIN tasks t ON t.id = c.task_id WHERE 1${task()}) AS comments`);
  parts.push(`(SELECT CONCAT(COUNT(*), '.', COALESCE(MAX(f.id), 0)) FROM task_files f JOIN tasks t ON t.id = f.task_id WHERE 1${task()}) AS files`);
  parts.push(`(SELECT CONCAT(COUNT(*), '.', COALESCE(UNIX_TIMESTAMP(MAX(updated_at)), 0)) FROM announcements) AS announcements`);
  parts.push(`(SELECT CONCAT(COUNT(*), '.', COALESCE(MAX(id), 0)) FROM warnings${warned()}) AS warnings`);
  // Qoldiq tuzatishi ham shu belgiga kiradi — buxgalter o'zgartirsa xodimda ham yangilansin
  parts.push(`(SELECT CONCAT(COUNT(*), '.', COALESCE(MAX(id), 0),
    '.', (SELECT CONCAT(COUNT(*), '-', COALESCE(UNIX_TIMESTAMP(MAX(updated_at)), 0), '-', COALESCE(SUM(amount), 0)) FROM salary_carry${mine()}))
    FROM salary_entries${mine()}) AS salary`);
  // Majburiyat va bo'lim o'zgarsa ham belgi yangilansin
  parts.push(`(SELECT CONCAT(COUNT(*), '.', COALESCE(SUM(CHAR_LENGTH(COALESCE(duties, ''))), 0)) FROM users) AS users`);
  // Bo'lim o'zgarishi + a'zolik o'zgarishi bitta belgida
  parts.push(`(SELECT CONCAT(COUNT(*), '.', COALESCE(UNIX_TIMESTAMP(MAX(updated_at)), 0), '.', COALESCE(SUM(COALESCE(director_id, 0)), 0),
    '.', (SELECT CONCAT(COUNT(*), '-', COALESCE(SUM(user_id * 31 + department_id), 0)) FROM user_departments)) FROM departments) AS departments`);

  /**
   * Chiqimlar — faqat admin va buxgalteriyaga tegishli, shuning uchun
   * boshqalarga o'zgarmas belgi beriladi: ular uchun bu so'rovni bajarish ham,
   * natijasini ko'rsatish ham keraksiz. Summa ham belgiga kiradi — tahrirlash
   * ham sezilsin.
   */
  parts.push(`${canExpenses(me)
    ? `(SELECT CONCAT(COUNT(*), '.', COALESCE(MAX(id), 0), '.', COALESCE(SUM(amount), 0), '.',
        (SELECT CONCAT(COUNT(*), '-', COALESCE(MAX(id), 0)) FROM expense_categories)) FROM expenses)`
    : "'0'"} AS expenses`);

  /**
   * Kuryer balansi belgisi — bu bo'limni ko'rmaydiganlarga o'zgarmas qiymat
   * beriladi (chiqimlardagi bilan bir xil qoida). Kuryer faqat O'Z yozuvlarini
   * kuzatadi, buxgalter esa hammasini; summa ham belgiga kiradi, shuning uchun
   * yozuv tahrirlansa ham sahifa o'zi yangilanadi.
   */
  parts.push(`${courierRev()} AS courier`);

  /**
   * iPad do'koni belgisi — savdo, xarajat va kassa harakati. Summa va oxirgi
   * o'zgarish vaqti ham kiradi, shuning uchun tahrirlash ham sezilsin.
   */
  parts.push(`${canIpad(me)
    ? `CONCAT(
        (SELECT CONCAT(COUNT(*), '.', COALESCE(UNIX_TIMESTAMP(MAX(updated_at)), 0)) FROM ipad_sales), '|',
        (SELECT CONCAT(COUNT(*), '.', COALESCE(UNIX_TIMESTAMP(MAX(updated_at)), 0)) FROM ipad_expenses), '|',
        (SELECT CONCAT(COUNT(*), '.', COALESCE(UNIX_TIMESTAMP(MAX(updated_at)), 0)) FROM ipad_cash))`
    : "'0'"} AS ipad`);

  /**
   * Chat belgisi. Yangi xabar (`MAX(id)`), tahrirlangan yoki o'chirilgani
   * (`MAX(updated_at)`) va yangi xona ochilgani — uchalasi ham shu belgiga kiradi,
   * shuning uchun bo'limga qo'shilgan xodimning ro'yxatida chat o'zi paydo bo'ladi.
   */
  parts.push(`(SELECT CONCAT(COUNT(*), '.', COALESCE(MAX(m.id), 0), '.',
      COALESCE(UNIX_TIMESTAMP(MAX(m.updated_at)), 0), '.', (SELECT COUNT(*) FROM chat_rooms))
    FROM chat_messages m JOIN chat_rooms r ON r.id = m.room_id WHERE ${rooms()}) AS chat`);

  // Bildirishnomalar — rol farqi yo'q, har kim faqat o'ziga kelganini sanaydi
  P.push(me.id);
  parts.push(`(SELECT CONCAT(COUNT(*), '.', COALESCE(MAX(id), 0)) FROM notifications WHERE user_id = ?) AS notifications`);

  const badges = [];
  // Ogohlantirish belgisi — har doim faqat o'ziga kelganlari
  badges.push(`(SELECT COUNT(*) FROM warnings WHERE ${admin ? '0' : (P.push(me.id), 'user_id = ? AND seen_at IS NULL')}) AS b_warnings`);
  const annWhere = ann();
  P.push(me.id);
  badges.push(`(SELECT COUNT(*) FROM announcements a WHERE ${annWhere ? annWhere + ' AND ' : ''}NOT EXISTS
    (SELECT 1 FROM announcement_reads r WHERE r.announcement_id = a.id AND r.user_id = ?)) AS b_announcements`);
  badges.push(`(SELECT COUNT(*) FROM tasks t WHERE t.status <> 'bajarildi'${task()}) AS b_tasks`);
  P.push(me.id);
  badges.push(`(SELECT COUNT(*) FROM notifications WHERE user_id = ? AND read_at IS NULL) AS b_notifications`);

  // O'qilmagan chat xabarlari — barcha ko'rinadigan xonalar bo'yicha jami.
  // O'zining xabarlari sanalmaydi, o'chirilganlari ham hisobga kirmaydi.
  const chatRooms = rooms();
  P.push(me.id, me.id);
  badges.push(`(SELECT COUNT(*) FROM chat_messages m JOIN chat_rooms r ON r.id = m.room_id
     WHERE ${chatRooms} AND m.deleted_at IS NULL AND m.user_id <> ?
       AND m.id > COALESCE((SELECT cr.last_read_id FROM chat_reads cr
                             WHERE cr.room_id = m.room_id AND cr.user_id = ?), 0)) AS b_chat`);

  const row = await one(`SELECT ${[...parts, ...badges].join(', ')}`, P);
  res.json({
    rev: {
      tasks: row.tasks, comments: row.comments, files: row.files,
      announcements: row.announcements, warnings: row.warnings, salary: row.salary,
      users: String(row.users), departments: String(row.departments),
      notifications: String(row.notifications), expenses: String(row.expenses),
      chat: String(row.chat), courier: String(row.courier),
      ipad: String(row.ipad),
    },
    badges: {
      warnings: Number(row.b_warnings) || 0,
      announcements: Number(row.b_announcements) || 0,
      tasks: Number(row.b_tasks) || 0,
      notifications: Number(row.b_notifications) || 0,
      chat: Number(row.b_chat) || 0,
    },
  });
}));

export default r;
