/** The legend of El Silbón in 7 collectible fragments, one per whistle note. See docs/LEYENDA.md. */
export interface Fragment {
  note: string;
  title: string;
  text: string;
}

export const FRAGMENTS: Fragment[] = [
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
