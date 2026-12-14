// Minimal Memom Temp Mail API example (Node.js 18+, no dependencies).
// Get a key: sign in at https://tfm.memom.mom/ -> "My mailboxes" -> API panel.
//   export MEMOM_API_KEY=meow_xxx
//   node node_example.mjs [prefix]

const API = 'https://tfm.memom.mom/api/v1';
const headers = {
  Authorization: `Bearer ${process.env.MEMOM_API_KEY}`,
  'Content-Type': 'application/json',
};

async function call(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(`${method} ${path} -> ${res.status}: ${data.message}`);
  return data;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const me = await call('GET', '/me');
console.log('User:', me.user.name, '| quota:', me.quota);

const prefix = process.argv[2];
const { mailbox } = await call('POST', '/mailboxes', prefix ? { prefix } : {});
console.log('Inbox:', mailbox.address, '(use it to sign up somewhere)');

const deadline = Date.now() + 120_000;
let found = false;
while (Date.now() < deadline) {
  const { emails } = await call('GET', `/mailboxes/${mailbox.address}/emails?unread_only=1&limit=5`);
  if (emails.length) {
    const [mail] = emails;
    console.log('From:', mail.from_address);
    console.log('Subject:', mail.subject);
    console.log('Code:', mail.verification_code);
    found = true;
    break;
  }
  await sleep(5000);
}
if (!found) console.log('No mail yet.');
