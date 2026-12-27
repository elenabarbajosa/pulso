// Espacios de claves aislados por usuario interno. Ninguna clave se construye con datos del navegador sin validar.
const P = "pulso";

export const K = {
  profile: (uid: string) => `${P}:u:${uid}:profile`,
  state: (uid: string, name: "prefs" | "views" | "goals") => `${P}:u:${uid}:state:${name}`,
  journal: (uid: string) => `${P}:u:${uid}:journal`,
  days: (uid: string) => `${P}:u:${uid}:days`,
  whoopTokens: (uid: string) => `${P}:u:${uid}:whoop:tokens`,
  sync: (uid: string) => `${P}:u:${uid}:sync`,
  cache: (uid: string, name: string) => `${P}:u:${uid}:cache:${name}`,
  idxProvider: (provider: string, sub: string) => `${P}:idx:${provider}:${sub}`,
  idxWhoop: (whoopUserId: string | number) => `${P}:idx:whoop:${whoopUserId}`,
  oauthState: (state: string) => `${P}:oauth:state:${state}`,
  rl: (scope: string, id: string, bucket: number) => `${P}:rl:${scope}:${id}:${bucket}`,
  lock: (name: string) => `${P}:lock:${name}`,
  invites: `${P}:invites`,
  users: `${P}:users`,
} as const;

export const userKeys = (uid: string): string[] => [
  K.profile(uid),
  K.state(uid, "prefs"),
  `${K.state(uid, "prefs")}:rev`,
  K.state(uid, "views"),
  `${K.state(uid, "views")}:rev`,
  K.state(uid, "goals"),
  `${K.state(uid, "goals")}:rev`,
  K.journal(uid),
  K.days(uid),
  K.whoopTokens(uid),
  K.sync(uid),
  K.cache(uid, "profile"),
  K.cache(uid, "body"),
];
