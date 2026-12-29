/** The app's name, used in titles, the sidebar and the sign-in page. */
export const APP_NAME = 'OpenPorch';
/** The cookie that keeps you signed in. */
export const SESSION = process.env.NODE_ENV === 'production' ? '__Host-session' : 'inbox_session';
export const SOURCE_URL = 'https://github.com/landynleecurley/openporch';
/** Puts a new copy on Vercel with a Neon database, and asks only for SETTINGS_KEY. The README has the same link. */
export const DEPLOY_URL =
  'https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Flandynleecurley%2Fopenporch&project-name=openporch&repository-name=openporch'
  + '&env=SETTINGS_KEY&envDescription=Make%20up%20a%20long%20random%20value%2C%20at%20least%2020%20characters.%20Keep%20it%3A%20the%20setup%20asks%20for%20it%20next.&envLink=https%3A%2F%2Fgithub.com%2Flandynleecurley%2Fopenporch%23set-it-up'
  + '&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%2C%22protocol%22%3A%22storage%22%7D%5D';
