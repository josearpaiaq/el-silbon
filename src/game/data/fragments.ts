import { getLang } from "../../core/i18n";

/** The legend of El Silbón in 7 collectible fragments, one per whistle note. See docs/LEYENDA.md. */
export interface Fragment {
  note: string;
  title: string;
  text: string;
}

const ES: Fragment[] = [
  {
    note: "Do",
    title: "El hijo consentido",
    text: "En un hato de los llanos vivía un muchacho al que nunca le negaron nada. Creció caprichoso y violento, y aprendió que todo lo que quería, alguien se lo tenía que dar.",
  },
  {
    note: "Re",
    title: "La asadura",
    text: "Una tarde exigió comer asadura de venado. Su padre salió a cazar, pero volvió con las manos vacías. Ciego de rabia, el hijo lo mató, le sacó las entrañas y se las llevó a su madre para que las cocinara.",
  },
  {
    note: "Mi",
    title: "El abuelo",
    text: "La madre descubrió la verdad y llamó al abuelo. El viejo ató al muchacho a un botalón y lo azotó con un chaparro hasta abrirle la espalda. Por eso todavía hoy le teme al chaparro.",
  },
  {
    note: "Fa",
    title: "El castigo",
    text: "Le frotaron ají picante en las heridas y le soltaron a los perros, que lo persiguieron por la sabana hasta perderlo de vista. Por eso todavía hoy huye del ají y del ladrido de los perros.",
  },
  {
    note: "Sol",
    title: "La maldición",
    text: "Antes de que se fuera, el abuelo lo maldijo: cargaría para siempre un saco con los huesos de su padre. Desde entonces vaga por el llano buscando más huesos para su saco. Quien recoge huesos de noche, lo llama.",
  },
  {
    note: "La",
    title: "El silbido",
    text: "Camina silbando las siete notas, subiendo de tono. Pero su silbido engaña: cuando suena cerca, está lejos, y cuando suena lejos... ya está a tu lado.",
  },
  {
    note: "Si",
    title: "El conteo",
    text: "Algunas noches deja el saco en la puerta de una casa y se pone a contar los huesos, uno por uno. Si alguien lo escucha, no pasa nada. Pero si nadie lo oye... antes del amanecer, alguien de esa casa muere.",
  },
];

const EN: Fragment[] = [
  {
    note: "Do",
    title: "The spoiled son",
    text: "On a ranch in the plains lived a boy who was never denied anything. He grew up spoiled and violent, and learned that whatever he wanted, someone had to give him.",
  },
  {
    note: "Re",
    title: "The deer's heart",
    text: "One afternoon he demanded to eat the organs of a deer. His father went hunting but came back empty-handed. Blind with rage, the son killed him, took his entrails and brought them to his mother to cook.",
  },
  {
    note: "Mi",
    title: "The grandfather",
    text: "The mother discovered the truth and called the grandfather. The old man tied the boy to a post and whipped him with a chaparro branch until his back split open. That is why, to this day, he fears the chaparro.",
  },
  {
    note: "Fa",
    title: "The punishment",
    text: "They rubbed hot chili into his wounds and set the dogs on him, chasing him across the savanna until he was gone. That is why, to this day, he flees from chili and from barking dogs.",
  },
  {
    note: "Sol",
    title: "The curse",
    text: "Before he fled, the grandfather cursed him: he would carry forever a sack with his father's bones. Since then he wanders the plains looking for more bones for his sack. Whoever picks up bones at night calls him.",
  },
  {
    note: "La",
    title: "The whistle",
    text: "He walks whistling seven notes, rising in pitch. But his whistle deceives: when it sounds close, he is far away, and when it sounds far... he is already by your side.",
  },
  {
    note: "Si",
    title: "The counting",
    text: "Some nights he leaves the sack at the door of a house and counts the bones, one by one. If someone hears it, nothing happens. But if nobody does... before dawn, someone in that house dies.",
  },
];

export const FRAGMENT_COUNT = ES.length;

/** Fragments in the current language. */
export const fragments = () => (getLang() === "en" ? EN : ES);
