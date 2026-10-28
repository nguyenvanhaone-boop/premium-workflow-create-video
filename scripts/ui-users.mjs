// Manage Kinora Studio accounts from the server shell, e.g. to create the first admin:
//   node scripts/ui-users.mjs add <username> --role admin --name "Tên hiển thị"
//   node scripts/ui-users.mjs passwd <username>
//   node scripts/ui-users.mjs list
// Docker: docker compose exec ui node scripts/ui-users.mjs add <username> --role admin
// The password is read from KINORA_PASSWORD, or prompted for when unset.
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline/promises';
import {ROLES, checkPassword, checkUsername, hashPassword, openUserStore, userView} from './ui-auth.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

async function readPassword() {
  if (process.env.KINORA_PASSWORD) return process.env.KINORA_PASSWORD;
  const rl = createInterface({input: process.stdin, output: process.stdout, terminal: true});
  // Hide the typed characters.
  rl._writeToOutput = (text) => { if (text.includes('Mật khẩu')) process.stdout.write(text); };
  const password = await rl.question('Mật khẩu (ít nhất 8 ký tự): ');
  rl.close(); process.stdout.write('\n');
  return password;
}

const [command, username, ...rest] = process.argv.slice(2);
const flag = (name) => { const index = rest.indexOf(`--${name}`); return index >= 0 ? rest[index + 1] : undefined; };
const store = await openUserStore(path.join(root, 'n8n', 'data', 'kinora-users.json'));
const data = await store.load();

if (command === 'list') {
  console.table(data.users.map(userView));
} else if (command === 'add') {
  checkUsername(username);
  if (data.users.some((user) => user.username === username)) throw new Error(`${username} đã tồn tại.`);
  const role = flag('role') || 'editor';
  if (!ROLES.includes(role)) throw new Error(`--role phải là: ${ROLES.join(', ')}`);
  data.users.push({username, name: flag('name') || username, role, password: await hashPassword(checkPassword(await readPassword())), sessionVersion: 0, createdAt: new Date().toISOString()});
  await store.save();
  console.log(`Đã tạo ${username} (${role}).`);
} else if (command === 'passwd') {
  const user = data.users.find((item) => item.username === username);
  if (!user) throw new Error(`Không có tài khoản ${username}.`);
  user.password = await hashPassword(checkPassword(await readPassword()));
  user.sessionVersion = (user.sessionVersion || 0) + 1;
  user.disabled = false;
  await store.save();
  console.log(`Đã đổi mật khẩu và mở khoá ${username}.`);
} else {
  console.log('Dùng: node scripts/ui-users.mjs list | add <username> [--role admin|editor|viewer] [--name "..."] | passwd <username>');
  process.exitCode = 1;
}
