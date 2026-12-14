/** Minimal ES/EN translations. The current language lives at module level so game code can use t() too. */
export type Lang = "es" | "en";

const STORAGE_KEY = "silbon.lang";

const es = {
  "menu.subtitle": "Una noche en el llano",
  "menu.tagline": "Si lo oyes cerca, está lejos. Si lo oyes lejos... ya está aquí.",
  "menu.goal":
    "Sobrevive hasta las 6:00. Enciende las 3 fogatas con fósforos y kerosene para que la noche pase más rápido. Reúne los 7 fragmentos de la leyenda.",
  "menu.headphones": "🎧 Usa audífonos",
  "menu.codex": "📜 Leyenda descubierta",
  "menu.play": "Jugar",
  "menu.ranking": "Ranking",
  "menu.book": "Libro de los Muertos",
  "menu.playingAs": "Jugando como",
  "menu.signOut": "Cerrar sesión",
  "menu.guest": "Juegas como invitado",
  "menu.signIn": "Iniciar sesión / Crear cuenta",
  "pause.title": "Pausa",
  "pause.continue": "Continuar",
  "pause.menu": "Menú",
  "pause.controls": "Controles",
  "pause.items": "Objetos",
  "menu.legend": "La leyenda",
  "help.move": "moverse",
  "help.run": "correr (cansa)",
  "help.crouch": "agacharse (más silencioso)",
  "help.use": "recoger, encender, esconderse",
  "help.flashlight": "linterna (te delata)",
  "help.whip": "chaparro (si está cerca)",
  "help.camera": "1ª / 3ª persona",
  "help.pause": "pausa",
  "help.matches": "fósforos + 🛢️ kerosene: encienden una fogata (refugio)",
  "help.aji": "ají: si te atrapa, lo espanta una vez",
  "help.chaparro": "chaparro: lo aleja con Q",
  "help.battery": "baterías: recargan la linterna",
  "help.bone": "hueso: da puntos, pero lo atrae",
  "help.fragment": "fragmento: parte de la leyenda (congela la noche al leerlo)",
  "help.house": "casas y perros: refugio por un rato",
  "codex.locked": "Aún no encontrado",
  "codex.found": "{found} de {total} fragmentos encontrados",
  "panel.close": "✕ Cerrar",
  "panel.loading": "Cargando…",
  "ranking.error": "No se pudo cargar el ranking.",
  "ranking.empty": "Nadie ha sobrevivido todavía. Sé el primero.",
  "book.error": "No se pudo abrir el libro.",
  "book.empty": "El libro está en blanco. Por ahora.",
  "book.survived": "sobrevivió",
  "book.listen": "🔊 Escuchar",
  "auth.title": "Tu cuenta",
  "auth.info":
    "Con una cuenta tu nombre aparece en el ranking y tus leyendas quedan en el Libro de los Muertos. Públicamente solo se muestra tu nombre y la inicial de tu apellido.",
  "end.won": "Amaneció",
  "end.dead": "Te encontró",
  "end.survived": "Sobreviviste a la noche",
  "end.at": "A las {clock}, {place}",
  "end.score": "Puntos",
  "end.fragments": "Fragmentos",
  "end.writing": "El cuentacuentos recuerda tu noche…",
  "end.loginToSave": "Inicia sesión para guardar tu leyenda y entrar al ranking",
  "end.saving": "Guardando en el Libro de los Muertos…",
  "end.saved": "📖 Tu leyenda quedó escrita en el Libro de los Muertos.",
  "end.saveError": "No se pudo guardar tu leyenda.",
  "end.retry": "Intentar otra noche",
  "end.menu": "Menú",
  "end.offline":
    "Esa noche el llano se tragó otro silbido. Dicen que todavía se oyen tus pasos entre las palmas, buscando el camino que nunca encontraste.",
  "hud.matches": "fósforos",
  "place.chapel": "cerca de la capilla",
  "place.house": "junto a una casa abandonada",
  "place.campfire": "junto a una fogata",
  "place.plain": "en medio del llano abierto",
  "item.matches": "fósforos",
  "item.kerosene": "kerosene",
  "item.aji": "ají picante",
  "item.chaparro": "chaparro",
  "item.battery": "baterías",
  "item.bone": "un hueso",
  "item.fragment": "un fragmento de la leyenda",
  "prompt.pickUp": "E — recoger {item}",
  "prompt.campfire": "E — encender la fogata (fósforos + kerosene)",
  "prompt.hide": "E — esconderte en la casa",
  "prompt.leave": "E — salir de la casa",
  "prompt.closeFragment": "E — seguir (la noche está detenida)",
  "msg.picked": "Recogiste {item}",
  "msg.needMatches": "Necesitas fósforos",
  "msg.needKerosene": "Necesitas kerosene",
  "msg.fireLit": "Fogata encendida ({lit}/{total}). Aquí no puede entrar.",
  "msg.chapelLit": "Las velas de la capilla se encendieron. La noche pasa más rápido.",
  "msg.boneHeard": "Algo en la oscuridad ha oído el hueso...",
  "msg.noBattery": "La linterna se quedó sin batería",
  "msg.noBatteryShort": "Sin batería",
  "msg.noChaparro": "No tienes chaparro",
  "msg.tooFar": "Está demasiado lejos",
  "msg.chaparro": "¡Chaparrazo! Huyó al llano.",
  "msg.aji": "¡El ají lo hizo retroceder!",
  "msg.hidden": "Te escondiste. No te quedes mucho tiempo...",
  "msg.counting": "Algo dejó caer un saco en la puerta. Está contando huesos... ¡SAL!",
  "msg.dogBarks": "Un perro ladra. El Silbón retrocede.",
  "msg.dogTired": "El perro dejó de ladrar...",
  "msg.camera3rd": "Cámara en tercera persona",
  "msg.camera1st": "Cámara en primera persona",
};

type Key = keyof typeof es;

const en: Record<Key, string> = {
  "menu.subtitle": "A night on the plains",
  "menu.tagline": "If you hear him close, he is far. If you hear him far... he is already here.",
  "menu.goal":
    "Survive until 6:00 am. Light the 3 campfires with matches and kerosene to make the night pass faster. Find the 7 fragments of the legend.",
  "menu.headphones": "🎧 Use headphones",
  "menu.codex": "📜 Legend discovered",
  "menu.play": "Play",
  "menu.ranking": "Ranking",
  "menu.book": "Book of the Dead",
  "menu.playingAs": "Playing as",
  "menu.signOut": "Sign out",
  "menu.guest": "Playing as guest",
  "menu.signIn": "Sign in / Create account",
  "pause.title": "Paused",
  "pause.continue": "Continue",
  "pause.menu": "Menu",
  "pause.controls": "Controls",
  "pause.items": "Items",
  "menu.legend": "The legend",
  "help.move": "move",
  "help.run": "run (tiring)",
  "help.crouch": "crouch (quieter)",
  "help.use": "pick up, light, hide",
  "help.flashlight": "flashlight (gives you away)",
  "help.whip": "chaparro whip (when he is close)",
  "help.camera": "1st / 3rd person",
  "help.pause": "pause",
  "help.matches": "matches + 🛢️ kerosene: light a campfire (shelter)",
  "help.aji": "chili: if he catches you, scares him off once",
  "help.chaparro": "chaparro: drives him away with Q",
  "help.battery": "batteries: recharge the flashlight",
  "help.bone": "bone: points, but it draws him to you",
  "help.fragment": "fragment: part of the legend (the night stops while you read)",
  "help.house": "houses and dogs: shelter for a while",
  "codex.locked": "Not found yet",
  "codex.found": "{found} of {total} fragments found",
  "panel.close": "✕ Close",
  "panel.loading": "Loading…",
  "ranking.error": "Could not load the ranking.",
  "ranking.empty": "Nobody has survived yet. Be the first.",
  "book.error": "Could not open the book.",
  "book.empty": "The book is blank. For now.",
  "book.survived": "survived",
  "book.listen": "🔊 Listen",
  "auth.title": "Your account",
  "auth.info":
    "With an account your name shows up in the ranking and your legends are kept in the Book of the Dead. Only your first name and last-name initial are shown publicly.",
  "end.won": "Dawn",
  "end.dead": "He found you",
  "end.survived": "You survived the night",
  "end.at": "At {clock}, {place}",
  "end.score": "Score",
  "end.fragments": "Fragments",
  "end.writing": "The storyteller remembers your night…",
  "end.loginToSave": "Sign in to save your legend and join the ranking",
  "end.saving": "Writing in the Book of the Dead…",
  "end.saved": "📖 Your legend is now written in the Book of the Dead.",
  "end.saveError": "Could not save your legend.",
  "end.retry": "Try another night",
  "end.menu": "Menu",
  "end.offline":
    "That night the plains swallowed another whistle. They say your footsteps can still be heard among the palms, looking for the path you never found.",
  "hud.matches": "matches",
  "place.chapel": "near the chapel",
  "place.house": "by an abandoned house",
  "place.campfire": "by a campfire",
  "place.plain": "in the middle of the open plains",
  "item.matches": "matches",
  "item.kerosene": "kerosene",
  "item.aji": "hot chili (ají)",
  "item.chaparro": "a chaparro whip",
  "item.battery": "batteries",
  "item.bone": "a bone",
  "item.fragment": "a fragment of the legend",
  "prompt.pickUp": "E — pick up {item}",
  "prompt.campfire": "E — light the campfire (matches + kerosene)",
  "prompt.hide": "E — hide in the house",
  "prompt.leave": "E — leave the house",
  "prompt.closeFragment": "E — continue (the night is frozen)",
  "msg.picked": "You picked up {item}",
  "msg.needMatches": "You need matches",
  "msg.needKerosene": "You need kerosene",
  "msg.fireLit": "Campfire lit ({lit}/{total}). He cannot come in here.",
  "msg.chapelLit": "The chapel candles lit up. The night passes faster.",
  "msg.boneHeard": "Something in the dark heard the bone...",
  "msg.noBattery": "The flashlight ran out of battery",
  "msg.noBatteryShort": "No battery",
  "msg.noChaparro": "You have no whip",
  "msg.tooFar": "He is too far away",
  "msg.chaparro": "Whip crack! He fled into the plains.",
  "msg.aji": "The chili drove him back!",
  "msg.hidden": "You are hiding. Don't stay too long...",
  "msg.counting": "Something dropped a sack at the door. It is counting bones... GET OUT!",
  "msg.dogBarks": "A dog barks. El Silbón backs away.",
  "msg.dogTired": "The dog stopped barking...",
  "msg.camera3rd": "Third-person camera",
  "msg.camera1st": "First-person camera",
};

const dictionaries: Record<Lang, Record<Key, string>> = { es, en };

function detectLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "es" || saved === "en") return saved;
  } catch {
    // storage unavailable
  }
  return "es"; // Spanish by default; English only when the player picks it
}

let current: Lang = detectLang();

export const getLang = () => current;

export function setLang(lang: Lang) {
  current = lang;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // storage unavailable: the choice just won't persist
  }
}

/** Translate a key, replacing {placeholders}. */
export function t(key: Key, params: Record<string, string | number> = {}): string {
  return dictionaries[current][key].replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? ""));
}
