/* Mittenz content: German A1.
 * Add words/topics here; the app picks them up automatically.
 * Word entry: [german (nouns WITH article), [english answers; first one is shown], [optional extra German answers], {optional id: old id}]
 * Never change an existing word's id (it comes from the German text): saved progress is keyed by it.
 */
(function () {
  const slug = (s) =>
    s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");

  const topic = (id, name, de, icon, words) => ({
    id, name, de, icon,
    words: words.map(([german, en, alt, o]) => ({
      id: (o && o.id) || id + ":" + slug(german), // o.id = the old id of a word that moved topics (keeps saved progress)
      de: german,
      en,
      alt: alt || [],
      noun: /^(der|die|das) /.test(german),
    })),
  });

  const vocab = [
    topic("expressions", "Greetings & expressions", "Begrüßungen & Ausdrücke", "👋", [
      ["Hallo", ["hi", "hello", "hey"]],
      ["Guten Morgen", ["good morning", "morning"]],
      ["Guten Tag", ["good day", "hello", "good afternoon"]],
      ["Guten Abend", ["good evening", "evening"]],
      ["Gute Nacht", ["good night"]],
      ["Tschüss", ["bye", "goodbye", "see you", "see you later", "see ya", "later"]],
      ["Auf Wiedersehen", ["goodbye", "bye", "see you", "see you later", "see you again"]],
      ["Bitte", ["please", "you're welcome", "you are welcome", "here you go"]],
      ["Danke", ["thank you", "thanks", "thank you very much"]],
      ["Entschuldigung", ["excuse me", "sorry", "pardon me", "i'm sorry", "i am sorry"]],
    ]),
    topic("family", "Family", "Familie", "👨‍👩‍👧", [
      ["die Mutter", ["mother", "mom", "mum", "mommy", "mummy"]],
      ["der Vater", ["father", "dad", "daddy"]],
      ["die Schwester", ["sister", "sis"]],
      ["der Bruder", ["brother", "bro"]],
      ["die Eltern", ["parents"]],
      ["die Großmutter", ["grandmother", "grandma", "granny", "gran"], ["die Oma"]],
      ["der Großvater", ["grandfather", "grandpa", "granddad", "grandad"], ["der Opa"]],
      ["der Sohn", ["son"]],
      ["die Tochter", ["daughter"]],
      ["das Kind", ["child", "kid"]],
    ]),
    topic("animals", "Animals", "Tiere", "🐶", [
      ["der Hund", ["dog"]],
      ["die Katze", ["cat", "kitty"]],
      ["der Vogel", ["bird"]],
      ["das Pferd", ["horse"]],
      ["die Kuh", ["cow"]],
      ["das Schwein", ["pig"]],
      ["der Fisch", ["fish"]],
      ["die Maus", ["mouse"]],
      ["das Schaf", ["sheep"]],
      ["der Bär", ["bear"]],
    ]),
    topic("colors", "Colors", "Farben", "🎨", [
      ["rot", ["red"]],
      ["blau", ["blue"]],
      ["grün", ["green"]],
      ["gelb", ["yellow"]],
      ["schwarz", ["black"]],
      ["weiß", ["white"]],
      ["braun", ["brown"]],
      ["grau", ["gray", "grey"]],
      ["orange", ["orange"]],
      ["rosa", ["pink"]],
    ]),
    topic("fruits", "Fruits", "Obst", "🍓", [
      ["der Apfel", ["apple"], [], { id: "food:der-apfel" }],
      ["die Banane", ["banana"]],
      ["die Orange", ["orange"]],
      ["die Birne", ["pear"]],
      ["die Erdbeere", ["strawberry"]],
      ["die Traube", ["grape"]],
      ["die Zitrone", ["lemon"]],
      ["die Kirsche", ["cherry"]],
      ["der Pfirsich", ["peach"]],
      ["die Ananas", ["pineapple"]],
    ]),
    topic("food", "Food", "Essen", "🍝", [
      ["das Brot", ["bread"]],
      ["der Käse", ["cheese"]],
      ["das Ei", ["egg"]],
      ["der Reis", ["rice"]],
      ["die Suppe", ["soup"]],
      ["der Kuchen", ["cake"]],
      ["das Fleisch", ["meat"]],
      ["die Kartoffel", ["potato"]],
      ["die Nudeln", ["noodles", "pasta"]],
      ["der Salat", ["salad"]],
    ]),
    topic("drinks", "Drinks", "Getränke", "🥤", [
      ["das Wasser", ["water"], [], { id: "food:das-wasser" }],
      ["die Milch", ["milk"], [], { id: "food:die-milch" }],
      ["der Kaffee", ["coffee"], [], { id: "food:der-kaffee" }],
      ["der Tee", ["tea"]],
      ["der Saft", ["juice"]],
      ["das Bier", ["beer"]],
      ["der Wein", ["wine"]],
      ["die Cola", ["cola", "coke"], ["das Cola"]],
      ["die Limonade", ["lemonade"]],
      ["das Mineralwasser", ["mineral water", "sparkling water"]],
    ]),
  ];

  /* Grammar. Section types: p (html text), table, mittenz (comment from the mascot; mood = mascot file name).
   * Exercise: text with ___ for the blank (1-3 words), hint = English translation, answers = every accepted answer. */
  const grammar = [
    {
      id: "articles",
      name: "Der, die, das",
      de: "Artikel",
      icon: "🏷️",
      sections: [
        { t: "p", html: "Every German noun has a <b>gender</b>: <b>der</b> (masculine), <b>die</b> (feminine) or <b>das</b> (neuter). It has nothing to do with meaning. A girl is <i>das Mädchen</i>, a neuter word!" },
        { t: "table", head: ["der", "die", "das"], rows: [["der Hund", "die Katze", "das Pferd"], ["der Vater", "die Mutter", "das Kind"]] },
        { t: "mittenz", mood: "Excited2", html: "Always learn a noun <b>with its article</b>. “Katze” alone is only half a word. “die Katze” is the whole thing. Trust me, I'm a cat." },
        { t: "p", html: "<b>ein</b> and <b>eine</b> mean “a”: <b>ein</b> Hund, <b>ein</b> Pferd, <b>eine</b> Katze. Feminine nouns get an extra -e." },
        { t: "p", html: "In the plural it is always <b>die</b>: <i>die Hunde</i>, <i>die Eltern</i>." },
        { t: "mittenz", mood: "Decisive1", html: "The plural is the easy part: it's <b>always die</b>. One rule that doesn't make me hiss." },
      ],
      exercises: [
        { text: "___ Hund ist groß.", hint: "The dog is big.", answers: ["der"] },
        { text: "___ Katze schläft.", hint: "The cat is sleeping.", answers: ["die"] },
        { text: "___ Pferd ist braun.", hint: "The horse is brown.", answers: ["das"] },
        { text: "Das ist ___ Bruder.", hint: "That is a brother.", answers: ["ein"] },
        { text: "Das ist ___ Katze.", hint: "That is a cat.", answers: ["eine"] },
        { text: "Das ist ___ Kind.", hint: "That is a child. (a or the both work)", answers: ["ein", "das"] },
        { text: "___ Eltern sind nett.", hint: "The parents are nice.", answers: ["die"] },
        { text: "___ Schwester heißt Anna.", hint: "The sister is called Anna.", answers: ["die"] },
        { text: "___ Brot ist frisch.", hint: "The bread is fresh.", answers: ["das"] },
        { text: "___ Apfel ist rot.", hint: "The apple is red.", answers: ["der"] },
      ],
    },
    {
      id: "sein-haben",
      name: "sein & haben",
      de: "to be & to have",
      icon: "⭐",
      sections: [
        { t: "p", html: "<b>sein</b> (to be) and <b>haben</b> (to have) are the two most important verbs in German. They are irregular, so you simply have to memorize them." },
        { t: "table", head: ["", "sein", "haben"], rows: [["ich", "bin", "habe"], ["du", "bist", "hast"], ["er / sie / es", "ist", "hat"], ["wir", "sind", "haben"], ["ihr", "seid", "habt"], ["sie / Sie", "sind", "haben"]] },
        { t: "mittenz", mood: "Normal2", html: "Yes, they're irregular. No, there's no shortcut. I learned them the way I learn everything: with snacks." },
        { t: "p", html: "<b>Careful:</b> German says “I have hunger” where English says “I am hungry”: <i>Ich habe Hunger.</i>" },
        { t: "mittenz", mood: "Excited1", html: "Ich habe Hunger! Did somebody say fish?" },
      ],
      exercises: [
        { text: "Ich ___ müde.", hint: "I am tired.", answers: ["bin"] },
        { text: "Du ___ nett.", hint: "You are nice.", answers: ["bist"] },
        { text: "Er ___ Lehrer.", hint: "He is a teacher.", answers: ["ist"] },
        { text: "Wir ___ Freunde.", hint: "We are friends.", answers: ["sind"] },
        { text: "Ihr ___ laut.", hint: "You (all) are loud.", answers: ["seid"] },
        { text: "Ich ___ einen Hund.", hint: "I have a dog.", answers: ["habe"] },
        { text: "Du ___ Hunger.", hint: "You are hungry.", answers: ["hast"] },
        { text: "Sie ___ eine Schwester.", hint: "She has a sister.", answers: ["hat"] },
        { text: "___ ___ Hunger?", hint: "Are you hungry? (to one friend)", answers: ["hast du"] },
        { text: "Ich ___.", hint: "I am not tired.", answers: ["bin nicht müde"] },
        { text: "Wir ___ ___ Kinder.", hint: "We have two children.", answers: ["haben zwei"] },
      ],
    },
    {
      id: "regular-verbs",
      name: "Regular verbs",
      de: "Verben im Präsens",
      icon: "🏃",
      sections: [
        { t: "p", html: "Most verbs follow a pattern. Take the <b>stem</b> (remove -en from the infinitive) and add an ending. Example: <b>machen</b> (to make, to do) has the stem <b>mach-</b>." },
        { t: "table", head: ["", "machen", "ending"], rows: [["ich", "mache", "-e"], ["du", "machst", "-st"], ["er / sie / es", "macht", "-t"], ["wir", "machen", "-en"], ["ihr", "macht", "-t"], ["sie / Sie", "machen", "-en"]] },
        { t: "mittenz", mood: "Decisive3", html: "Memorize <b>-e, -st, -t, -en, -t, -en</b> and you can use hundreds of verbs: wohnen, lernen, kommen, kaufen, kochen, hören... That's a lot of power for one little song." },
        { t: "p", html: "In a statement the verb always sits in <b>second position</b>: <i>Ich lerne Deutsch.</i> and <i>Heute lerne ich Deutsch.</i> Notice that <i>lerne</i> stays in 2nd place even when “heute” comes first!" },
        { t: "mittenz", mood: "Excited3", html: "Second place, always. The verb is like me at dinner: it never gives up the good spot." },
      ],
      exercises: [
        { text: "Ich ___ Deutsch. (lernen)", hint: "I learn German.", answers: ["lerne"] },
        { text: "Du ___ in Berlin. (wohnen)", hint: "You live in Berlin.", answers: ["wohnst"] },
        { text: "Er ___ aus Spanien. (kommen)", hint: "He comes from Spain.", answers: ["kommt"] },
        { text: "Wir ___ Kaffee. (trinken)", hint: "We drink coffee.", answers: ["trinken"] },
        { text: "Ihr ___ Brot. (kaufen)", hint: "You (all) buy bread.", answers: ["kauft"] },
        { text: "Sie ___ Fisch. (kochen)", hint: "They cook fish.", answers: ["kochen"] },
        { text: "Anna ___ Musik. (hören)", hint: "Anna listens to music.", answers: ["hört"] },
        { text: "Ich ___ Anna. (heißen)", hint: "My name is Anna.", answers: ["heiße"] },
        { text: "Heute ___ ___ Deutsch.", hint: "Today I learn German.", answers: ["lerne ich"] },
        { text: "Wo ___ ___?", hint: "Where do you live? (to one friend)", answers: ["wohnst du"] },
        { text: "Morgen ___ ___ Brot.", hint: "Tomorrow we buy bread.", answers: ["kaufen wir"] },
      ],
    },
  ];

  grammar.forEach((t) => t.exercises.forEach((e, i) => (e.id = t.id + ":" + (i + 1))));

  window.MITTENZ_DATA = {
    languages: [{ code: "de", name: "German", native: "Deutsch", flag: "🇩🇪" }],
    vocab,
    grammar,
  };
})();
