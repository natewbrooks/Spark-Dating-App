/**
 * In-browser stand-in for the Spark API and socket server, used by `vite build --mode demo`.
 * `vite.config.js` aliases `socket.io-client` to this file. Importing it also replaces `fetch`,
 * so nothing the visitor types can leave the page.
 */
const ME = "demo-visitor";
const STORAGE_KEY = "sparkDemoState";
const SEARCH_SECONDS = 2;
const CONFIG = { timeout_seconds: 15, poll_interval_seconds: 3 };

const LAST_LINE =
  "That is my whole script, I am only a demo bot! You can still type here, or go meet the others.";

const PEOPLE = [
  {
    id: "pixel",
    name: "Pixel",
    hue: 265,
    lines: [
      "Hey! I was drawn this morning, so this is technically my first date.",
      "Ha, I like that. What do you do when you are not testing dating apps?",
      "Good answer. I mostly collect retro games and pretend 8 bits is a personality.",
      "Okay, important question: pizza or tacos?",
      "I can work with that. Honestly this is going better than my last render.",
    ],
  },
  {
    id: "cosmo",
    name: "Cosmo",
    hue: 210,
    lines: [
      "Hi there! Greetings from somewhere left of the moon.",
      "Love it. Are you a morning person or a stargazing person?",
      "Noted. I once stayed up all night for a meteor shower and saw one cloud.",
      "If you could travel anywhere tomorrow, where would you go?",
      "Take me with you. I pack light, I am about two kilobytes.",
    ],
  },
  {
    id: "nimbus",
    name: "Nimbus",
    hue: 180,
    lines: [
      "Hello! Perfect weather for a chat, if I do say so myself.",
      "That made me smile. What song have you had on repeat lately?",
      "Adding it to my rainy day playlist.",
      "So what does your ideal Sunday look like?",
      "That sounds lovely. Mine is coffee, a long walk and zero thunder.",
    ],
  },
  {
    id: "gizmo",
    name: "Gizmo",
    hue: 140,
    lines: [
      "Beep boop. Just kidding, hi! How is your day going?",
      "Same here. I spent mine fixing a toaster that was not broken.",
      "It is broken now. Do you have any hobbies that got out of hand?",
      "Respect. I own eleven screwdrivers and can find two of them.",
      "You seem fun. I would let you hold the good screwdriver.",
    ],
  },
  {
    id: "waffles",
    name: "Waffles",
    hue: 25,
    lines: [
      "Hi! Yes, that is my real name. Well, my real fictional name.",
      "Fair enough! Sweet breakfast or savory breakfast?",
      "We can still be friends. What is the best thing you have cooked?",
      "Wow, save me a plate. I set off the smoke alarm making cereal.",
      "Long story. Anyway, you are officially invited to brunch.",
    ],
  },
];

const words = (list) => list.split(",");
const FREQUENCIES = words("never,occasionally,socially,often");

// Mirrors `schemas/preferences` in the API.
const OPTIONS = {
  genders: words(
    "male,female,non-binary,genderqueer,genderfluid,transgender (male to female),transgender (female to male)"
  ),
  orientations: words(
    "straight,gay,lesbian,bisexual,pansexual,asexual,demisexual,queer,questioning,omnisexual,sapiosexual,graysexual,heteroflexible,homoflexible,skoliosexual"
  ),
  pronouns: words("she/her,he/him,they/them,any,ask me"),
  "relationship-goals": words(
    "long term relationship,short term relationship,friends with benefits,casual dating,open relationship,not sure,prefer not to say"
  ),
  "personality-types": words("introvert,extrovert,ambivert"),
  "love-languages": words("touch,quality time,gift giving,acts of service,words of affirmation"),
  languages: words(
    "english,spanish,mandarin,hindi,arabic,french,russian,portuguese,bengali,german,japanese,korean,italian,turkish,vietnamese,polish,dutch,thai,greek,swedish,norwegian,finnish,hebrew,indonesian,tagalog"
  ),
  "attachment-styles": words("secure,anxious,avoidant,disorganized"),
  "political-views": words("progressive,liberal,moderate,conservative"),
  "zodiac-signs": words(
    "aries,taurus,gemini,cancer,leo,virgo,libra,scorpio,sagittarius,capricorn,aquarius,pisces"
  ),
  religions: words(
    "christianity,islam,judaism,buddhism,hinduism,sikhism,taoism,shinto,atheism,agnostic,spiritual,other"
  ),
  diets: words("omnivore,pescetarian,vegetarian,vegan,flexitarian"),
  "exercise-frequencies": words("everyday,often,sometimes,never"),
  pets: words("dogs,cats,fish,birds,reptiles,hamsters,guinea pigs,rabbits,none,other"),
  "smoke-frequencies": FREQUENCIES,
  "drink-frequencies": FREQUENCIES,
  "sleep-schedules": words("early_bird,night_owl,flexible,irregular"),
  interests: words(
    "music,movies,tv_shows,gaming,sports,fitness,travel,reading,tech,art,cooking,photography,fashion,animals,outdoors,cars,volunteering,nightlife,board_games,podcasts,dancing,coffee,gardening,hiking,anime,investing,food,collectibles,diy,spirituality,writing,camping,fishing,cycling,yoga,meditation,cats,dogs,concerts,makeup_beauty,skincare,baking,chess,languages,coding,woodworking,home_decor,astronomy,travel_photography,running"
  ),
};

// Fills in whatever onboarding does not ask for, so the profile page is not blank.
const SAMPLE_PROFILE = {
  bio: "This is a sample bio for the demo. Tap the pencil below to make it yours.",
  relationship_goal: "long term relationship",
  languages_spoken: ["english"],
  personality_type: "ambivert",
  love_language: "quality time",
  exercise_frequency: "sometimes",
  diet: "omnivore",
  sleep_schedule: "night_owl",
  occupation: "Demo visitor",
  interests: ["coffee", "hiking", "board_games", "music"],
  pets: ["cats"],
};

const freshState = () => ({
  user: { id: ME },
  profile: null,
  preferences: { target_gender: "any", age_min: 18, age_max: 70, max_distance: 50, extra_options: null },
  chats: {}, // keyed by person id, only matched ones outlive their session
  sessionId: null,
  turn: 0,
});

function loadState() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || freshState();
  } catch {
    return freshState();
  }
}

let state = loadState();
let queuedAt = null;
let photoUrl = null; // kept in memory, a photo can exceed the localStorage quota
let socket = null;
let room = null;

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage is unavailable, the demo still works until the next reload.
  }
}

const findPerson = (id) => PEOPLE.find((p) => p.id === id);

function avatar(name = "?", hue = 35) {
  return `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><rect width="600" height="600" fill="hsl(${hue} 55% 45%)"/><text x="300" y="400" fill="#fff" font-family="Arial, sans-serif" font-size="280" font-weight="bold" text-anchor="middle">${name[0]}</text></svg>`
  )}`;
}

/** The expiry must stay under 24.8 days, or `setTimeout` in `AuthContext` overflows and signs out. */
function createSession() {
  const exp = Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60;
  return { access_token: `demo.${btoa(JSON.stringify({ sub: ME, exp }))}.demo`, user: { id: ME } };
}

// ========== CHAT ==========

/** Stores a message and delivers it if the visitor has that chat open. */
function addMessage(chatId, author, content, system = false) {
  const message = {
    id: crypto.randomUUID(),
    author_uid: author,
    content,
    created_at: new Date().toISOString(),
    is_system: system,
  };
  state.chats[chatId].messages.push(message);
  save();
  if (room === chatId) {
    socket?.push("chat_received", { ...message, chat_id: chatId, session_id: chatId });
  }
}

function replyLater(chatId) {
  setTimeout(() => {
    const chat = state.chats[chatId];
    if (!chat) return;
    const sent = chat.messages.filter((m) => m.author_uid === chatId && !m.is_system).length;
    addMessage(chatId, chatId, findPerson(chatId).lines[sent] ?? LAST_LINE);
  }, 1800);
}

function describeChat(id) {
  const { messages } = state.chats[id];
  return {
    id,
    match_session_id: id,
    status: "active",
    last_message_at: messages.at(-1).created_at,
    last_message: messages.findLast((m) => !m.is_system) ?? null,
    other_user_uid: id,
    other_user: { first_name: findPerson(id).name },
    messages,
  };
}

// ========== MATCHMAKING ==========

const describeSession = () => ({
  role: "guest",
  session: {
    id: state.sessionId,
    other_user_uid: state.sessionId,
    other_user_first_name: findPerson(state.sessionId).name,
  },
});

/** Opens a session with the next person, skipping saved matches until everyone is matched. */
function startSession() {
  const queue = PEOPLE.map((_, i) => PEOPLE[(state.turn + i) % PEOPLE.length]);
  const person = queue.find((p) => !state.chats[p.id]) ?? queue[0];
  queuedAt = null;
  state.turn = PEOPLE.indexOf(person) + 1;
  state.sessionId = person.id;
  state.chats[person.id] ??= { matched: false, messages: [] };
  save();
  if (!state.chats[person.id].messages.length) replyLater(person.id);
}

function endSession() {
  queuedAt = null;
  if (!state.chats[state.sessionId]?.matched) delete state.chats[state.sessionId];
  state.sessionId = null;
  save();
  return {};
}

function poll() {
  if (state.sessionId) return { status: "found", ...describeSession() };
  if (!queuedAt) return { status: "cancelled", message: "User not in queue and not in session" };
  const elapsed = Math.floor((Date.now() - queuedAt) / 1000);
  if (elapsed >= SEARCH_SECONDS) {
    startSession();
    return poll();
  }
  return {
    status: "searching",
    time_elapsed: elapsed,
    time_remaining: CONFIG.timeout_seconds - elapsed,
  };
}

/** Records the visitor's like. Demo people always like back a moment later. */
function likePartner() {
  const id = state.sessionId;
  state.chats[id].matched = true;
  addMessage(id, ME, `${state.user.first_name} is interested!`, true);
  setTimeout(() => {
    if (state.sessionId !== id) return;
    addMessage(id, id, `${findPerson(id).name} is interested!`, true);
    socket?.push("mutual_match", { session_id: id, chat_id: id, partner_uid: id });
  }, 1500);
  return {};
}

// ========== FETCH ==========

const routes = {
  "GET /auth/phone/otp": () => ({}),
  "POST /auth/phone/otp": () => ({ session: createSession() }),

  "GET /user/me": () => state.user,
  "PUT /user/me": (body) => Object.assign(state.user, body),
  "DELETE /user/me": () => (state = freshState()),
  "GET /user/me/preferences": () => state.preferences,
  "PUT /user/me/preferences": (body) => (state.preferences = body),
  "GET /user/me/chats": () =>
    Object.keys(state.chats)
      .filter((id) => state.chats[id].matched)
      .map(describeChat)
      .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at)),

  "GET /profile/me": () => state.profile,
  "PUT /profile/me": (body) =>
    (state.profile = state.profile
      ? body
      : { ...SAMPLE_PROFILE, gender: body.gender, orientation: body.orientation }),
  "GET /profile/me/photos": () => [{ url: photoUrl ?? avatar(state.user.first_name) }],
  "POST /profile/me/photos": (form) => {
    photoUrl = URL.createObjectURL(form.get("photo"));
    return {};
  },

  "GET /matchmaking/me/config": () => CONFIG,
  "GET /matchmaking/me/session": () =>
    state.sessionId
      ? { state: "in_session", config: CONFIG, ...describeSession() }
      : { state: "idle", config: CONFIG },
  "DELETE /matchmaking/me/session": endSession,
  "DELETE /matchmaking/me/exit": endSession,
  "POST /matchmaking/me/join": () => {
    queuedAt = Date.now();
    return {};
  },
  "GET /matchmaking/me/poll": poll,
  "POST /matchmaking/me/session/match": likePartner,
  "GET /matchmaking/me/session/chats": () => state.chats[state.sessionId]?.messages ?? [],
  "GET /matchmaking/me/session/match-status": () => {
    const matched = Boolean(state.chats[state.sessionId]?.matched);
    return { you_matched: matched, they_matched: matched, is_mutual: matched };
  },
};

/** Handles the read-only paths that carry an id or an option name. */
function readDynamic(path) {
  const chatId = path.match(/^\/user\/me\/chats\/(\w+)$/)?.[1];
  if (state.chats[chatId]) return describeChat(chatId);
  const person = findPerson(path.match(/^\/profile\/(\w+)\/photos$/)?.[1]);
  if (person) return [{ url: avatar(person.name, person.hue) }];
  return OPTIONS[path.replace("/profile/", "")];
}

window.fetch = async (url, { method = "GET", body } = {}) => {
  const path = new URL(url, location.origin).pathname;
  const route = routes[`${method} ${path}`];
  const data = route
    ? route(typeof body === "string" ? JSON.parse(body) : body)
    : readDynamic(path);
  if (method !== "GET") save();
  return data === undefined
    ? Response.json({ detail: "Not found" }, { status: 404 })
    : Response.json(data);
};

// ========== SOCKET ==========

/** Covers the part of the `socket.io-client` API that `SocketContext` uses. */
export function io() {
  const handlers = {};
  const self = {
    on: (event, handler) => (handlers[event] ??= new Set()).add(handler),
    off: (event, handler) => (handler ? handlers[event]?.delete(handler) : delete handlers[event]),
    push: (event, data) => handlers[event]?.forEach((handler) => handler(data)),
    emit: (event, data) => {
      const chatId = data.session_id ?? data.chat_id;
      if (event === "join_session" || event === "join_chat") room = chatId;
      if (event === "chat_message" && state.chats[chatId]) {
        addMessage(chatId, ME, data.content);
        replyLater(chatId);
      }
    },
    close: () => {
      if (socket === self) socket = null;
    },
  };
  socket = self;
  setTimeout(() => self.push("connect"), 0);
  return self;
}

// ========== BANNER ==========

document.body.classList.add("flex", "flex-col");
document.getElementById("root").classList.add("min-h-0");
document.body.insertAdjacentHTML(
  "afterbegin",
  `<p role="note" class="bg-primary px-4 py-2 text-center text-xs text-darkest"><strong>Demo mode: the live backend is off.</strong> Spark normally matches real people who are online at the same time. Here you can try the whole app with simulated matches, and nothing you type leaves your browser.</p>`
);
