// Anagrafica di PROVA: articoli inventati, nessun dato reale delle strutture.
// Formato: [descrizione, unità di acquisto, unità di uscita, fattore, fefo]
// I materiali di consumo sono nelle categorie con consumo: true.

export const CATEGORIE = [
  {
    nome: 'Latticini e uova', prefisso: 'LAT', articoli: [
      ['Latte intero UHT 1 l', 'CT', 'LT', 12, true], ['Latte parzialmente scremato UHT 1 l', 'CT', 'LT', 12, true],
      ['Latte senza lattosio 1 l', 'CT', 'LT', 12, true], ['Panna da cucina 1 l', 'CT', 'LT', 12, true],
      ['Panna fresca da montare 1 l', 'CT', 'LT', 6, true], ['Burro 1 kg', 'CT', 'KG', 10, true],
      ['Burro monoporzione 10 g', 'CT', 'PZ', 200, true], ['Mozzarella fior di latte 1 kg', 'KG', 'KG', 1, true],
      ['Mozzarella per pizza filone 1 kg', 'KG', 'KG', 1, true], ['Ricotta vaccina 1,5 kg', 'PZ', 'KG', 1.5, true],
      ['Parmigiano Reggiano DOP 24 mesi', 'KG', 'KG', 1, false], ['Pecorino sardo stagionato', 'KG', 'KG', 1, false],
      ['Yogurt bianco 125 g', 'CT', 'PZ', 24, true], ['Yogurt alla frutta 125 g', 'CT', 'PZ', 24, true],
      ['Uova fresche categoria A', 'CT', 'PZ', 180, true], ['Uovo pastorizzato liquido 1 kg', 'CT', 'KG', 10, true],
    ],
  },
  {
    nome: 'Carne e salumi', prefisso: 'CAR', articoli: [
      ['Petto di pollo a fette', 'KG', 'KG', 1, true], ['Cosce di pollo', 'KG', 'KG', 1, true],
      ['Lonza di maiale', 'KG', 'KG', 1, true], ['Macinato misto bovino-suino', 'KG', 'KG', 1, true],
      ['Fesa di tacchino', 'KG', 'KG', 1, true], ['Girello di bovino', 'KG', 'KG', 1, true],
      ['Salsiccia fresca', 'KG', 'KG', 1, true], ['Arista di maiale', 'KG', 'KG', 1, true],
      ['Prosciutto cotto alta qualità', 'KG', 'KG', 1, true], ['Prosciutto crudo stagionato', 'KG', 'KG', 1, false],
      ['Salame tipo Milano', 'KG', 'KG', 1, false], ['Mortadella Bologna IGP', 'KG', 'KG', 1, true],
      ['Bresaola punta d\'anca', 'KG', 'KG', 1, true], ['Pancetta tesa', 'KG', 'KG', 1, true],
    ],
  },
  {
    nome: 'Pesce', prefisso: 'PES', articoli: [
      ['Filetto di merluzzo surgelato', 'CT', 'KG', 5, false], ['Calamari puliti surgelati', 'CT', 'KG', 5, false],
      ['Gamberi sgusciati surgelati', 'CT', 'KG', 5, false], ['Cozze fresche', 'KG', 'KG', 1, true],
      ['Vongole veraci', 'KG', 'KG', 1, true], ['Orata fresca 300-400 g', 'KG', 'KG', 1, true],
      ['Branzino fresco 300-400 g', 'KG', 'KG', 1, true], ['Tonno in olio d\'oliva 1,7 kg', 'CT', 'PZ', 6, false],
      ['Salmone affumicato a fette', 'KG', 'KG', 1, true], ['Polpo surgelato', 'CT', 'KG', 5, false],
      ['Alici sotto sale', 'PZ', 'KG', 1, false], ['Bottarga di muggine grattugiata', 'PZ', 'G', 100, false],
    ],
  },
  {
    nome: 'Ortofrutta', prefisso: 'ORT', articoli: [
      ['Pomodori ramati', 'KG', 'KG', 1, true], ['Pomodorini ciliegino', 'KG', 'KG', 1, true],
      ['Insalata iceberg', 'PZ', 'PZ', 1, true], ['Lattuga romana', 'PZ', 'PZ', 1, true],
      ['Zucchine', 'KG', 'KG', 1, true], ['Melanzane', 'KG', 'KG', 1, true], ['Peperoni misti', 'KG', 'KG', 1, true],
      ['Patate a pasta gialla', 'SACCO', 'KG', 10, false], ['Cipolle dorate', 'SACCO', 'KG', 10, false],
      ['Carote', 'KG', 'KG', 1, true], ['Limoni', 'KG', 'KG', 1, true], ['Arance da spremuta', 'KG', 'KG', 1, true],
      ['Mele golden', 'KG', 'KG', 1, true], ['Banane', 'KG', 'KG', 1, true], ['Anguria', 'KG', 'KG', 1, true],
      ['Melone giallo', 'KG', 'KG', 1, true], ['Basilico in vaso', 'PZ', 'PZ', 1, true], ['Prezzemolo a mazzo', 'PZ', 'PZ', 1, true],
    ],
  },
  {
    nome: 'Pasta, riso e farine', prefisso: 'PAS', articoli: [
      ['Spaghetti di semola 5 kg', 'CT', 'KG', 15, false], ['Penne rigate 5 kg', 'CT', 'KG', 15, false],
      ['Fusilli 5 kg', 'CT', 'KG', 15, false], ['Rigatoni 5 kg', 'CT', 'KG', 15, false],
      ['Malloreddus 1 kg', 'CT', 'KG', 6, false], ['Fregola sarda 1 kg', 'CT', 'KG', 6, false],
      ['Lasagne all\'uovo 1 kg', 'CT', 'KG', 6, false], ['Riso Carnaroli 5 kg', 'CT', 'KG', 10, false],
      ['Riso parboiled 5 kg', 'CT', 'KG', 10, false], ['Farina 00 25 kg', 'SACCO', 'KG', 25, false],
      ['Farina di semola rimacinata 25 kg', 'SACCO', 'KG', 25, false], ['Pasta senza glutine 500 g', 'CT', 'PZ', 12, false],
      ['Gnocchi di patate 1 kg', 'CT', 'KG', 6, true],
    ],
  },
  {
    nome: 'Dispensa', prefisso: 'DIS', articoli: [
      ['Olio extravergine di oliva 5 l', 'CT', 'LT', 20, false], ['Olio di semi di girasole 10 l', 'PZ', 'LT', 10, false],
      ['Aceto di vino bianco 1 l', 'CT', 'LT', 12, false], ['Aceto balsamico di Modena IGP 1 l', 'CT', 'LT', 6, false],
      ['Sale fino 1 kg', 'CT', 'KG', 10, false], ['Sale grosso 1 kg', 'CT', 'KG', 10, false],
      ['Zucchero semolato 1 kg', 'CT', 'KG', 10, false], ['Zucchero in bustine', 'CT', 'PZ', 1000, false],
      ['Polpa di pomodoro 2,5 kg', 'CT', 'PZ', 6, false], ['Passata di pomodoro 700 g', 'CT', 'PZ', 12, false],
      ['Pelati 2,5 kg', 'CT', 'PZ', 6, false], ['Legumi misti secchi 1 kg', 'CT', 'KG', 10, false],
      ['Ceci lessati 2,5 kg', 'CT', 'PZ', 6, false], ['Capperi sotto sale 1 kg', 'PZ', 'KG', 1, false],
      ['Olive nere denocciolate 2,5 kg', 'PZ', 'KG', 2.5, false], ['Pepe nero macinato 500 g', 'PZ', 'G', 500, false],
      ['Origano secco 250 g', 'PZ', 'G', 250, false], ['Maionese 5 kg', 'PZ', 'KG', 5, false],
      ['Ketchup bustine', 'CT', 'PZ', 200, false], ['Miele millefiori 1 kg', 'CT', 'KG', 6, false],
    ],
  },
  {
    nome: 'Surgelati', prefisso: 'SUR', articoli: [
      ['Piselli fini surgelati 2,5 kg', 'CT', 'KG', 10, false], ['Spinaci a cubetti surgelati 2,5 kg', 'CT', 'KG', 10, false],
      ['Patatine fritte surgelate 2,5 kg', 'CT', 'KG', 10, false], ['Verdure grigliate surgelate 1 kg', 'CT', 'KG', 6, false],
      ['Minestrone surgelato 2,5 kg', 'CT', 'KG', 10, false], ['Cornetto vuoto surgelato', 'CT', 'PZ', 60, false],
      ['Cornetto alla crema surgelato', 'CT', 'PZ', 60, false], ['Pizza margherita surgelata', 'CT', 'PZ', 20, false],
      ['Gelato fiordilatte vaschetta 5 l', 'VASC', 'LT', 5, false], ['Gelato cioccolato vaschetta 5 l', 'VASC', 'LT', 5, false],
      ['Ghiaccio in cubetti 10 kg', 'SACCO', 'KG', 10, false],
    ],
  },
  {
    nome: 'Pane e prodotti da forno', prefisso: 'PAN', articoli: [
      ['Pane casereccio', 'KG', 'KG', 1, true], ['Panino morbido 60 g', 'PZ', 'PZ', 1, true],
      ['Pane carasau', 'CT', 'KG', 5, false], ['Pane guttiau', 'CT', 'KG', 5, false],
      ['Fette biscottate monoporzione', 'CT', 'PZ', 200, false], ['Grissini monoporzione', 'CT', 'PZ', 200, false],
      ['Pane in cassetta 1 kg', 'PZ', 'KG', 1, true], ['Pane senza glutine monoporzione', 'CT', 'PZ', 24, true],
      ['Crackers monoporzione', 'CT', 'PZ', 200, false],
    ],
  },
  {
    nome: 'Colazione', prefisso: 'COL', articoli: [
      ['Caffè in grani 1 kg', 'CT', 'KG', 6, false], ['Caffè decaffeinato in grani 500 g', 'CT', 'KG', 6, false],
      ['Tè nero filtri', 'CT', 'PZ', 100, false], ['Tisane assortite filtri', 'CT', 'PZ', 100, false],
      ['Cacao solubile 1 kg', 'CT', 'KG', 6, false], ['Cereali corn flakes 1 kg', 'CT', 'KG', 6, false],
      ['Muesli 1 kg', 'CT', 'KG', 6, false], ['Marmellata monoporzione', 'CT', 'PZ', 300, false],
      ['Crema spalmabile monoporzione', 'CT', 'PZ', 120, false], ['Succo di frutta 200 ml', 'CT', 'PZ', 24, false],
      ['Spremuta d\'arancia 1 l', 'CT', 'LT', 6, true], ['Biscotti frollini 1 kg', 'CT', 'KG', 6, false],
    ],
  },
  {
    nome: 'Pasticceria', prefisso: 'PST', articoli: [
      ['Cioccolato fondente 55% 5 kg', 'PZ', 'KG', 5, false], ['Cioccolato al latte 5 kg', 'PZ', 'KG', 5, false],
      ['Zucchero a velo 1 kg', 'CT', 'KG', 10, false], ['Lievito di birra fresco 500 g', 'PZ', 'G', 500, true],
      ['Lievito per dolci 1 kg', 'PZ', 'KG', 1, false], ['Mandorle pelate 1 kg', 'PZ', 'KG', 1, false],
      ['Nocciole tostate 1 kg', 'PZ', 'KG', 1, false], ['Base per crema pasticcera 1 kg', 'CT', 'KG', 6, false],
      ['Panna vegetale 1 l', 'CT', 'LT', 12, true], ['Savoiardi 1 kg', 'CT', 'KG', 5, false],
      ['Mascarpone 500 g', 'CT', 'KG', 6, true], ['Gelatina in fogli 1 kg', 'PZ', 'KG', 1, false],
    ],
  },
  {
    nome: 'Bevande analcoliche', prefisso: 'BEV', articoli: [
      ['Acqua naturale 0,5 l PET', 'CF', 'PZ', 24, false], ['Acqua frizzante 0,5 l PET', 'CF', 'PZ', 24, false],
      ['Acqua naturale 1,5 l PET', 'CF', 'PZ', 6, false], ['Cola lattina 33 cl', 'CT', 'PZ', 24, false],
      ['Aranciata lattina 33 cl', 'CT', 'PZ', 24, false], ['Tè freddo limone lattina 33 cl', 'CT', 'PZ', 24, false],
      ['Cola sciroppo post-mix bag in box 10 l', 'PZ', 'LT', 10, false], ['Tonica 20 cl vetro', 'CT', 'PZ', 24, false],
      ['Succo ACE 1 l', 'CT', 'LT', 12, false], ['Sciroppo di menta 1 l', 'CT', 'LT', 6, false],
      ['Anidride carbonica bombola', 'PZ', 'PZ', 1, false],
    ],
  },
  {
    nome: 'Birra, vino e liquori', prefisso: 'ALC', articoli: [
      ['Birra in fusto 20 l', 'FUS', 'LT', 20, false], ['Birra lattina 33 cl', 'CT', 'PZ', 24, false],
      ['Birra bottiglia 33 cl', 'CT', 'PZ', 24, false], ['Vino bianco della casa bag in box 10 l', 'PZ', 'LT', 10, false],
      ['Vino rosso della casa bag in box 10 l', 'PZ', 'LT', 10, false], ['Vermentino DOC 75 cl', 'CT', 'BT', 6, false],
      ['Cannonau DOC 75 cl', 'CT', 'BT', 6, false], ['Prosecco DOC 75 cl', 'CT', 'BT', 6, false],
      ['Gin 70 cl', 'CT', 'BT', 6, false], ['Vodka 70 cl', 'CT', 'BT', 6, false], ['Rum bianco 70 cl', 'CT', 'BT', 6, false],
      ['Amaro alle erbe 70 cl', 'CT', 'BT', 6, false], ['Mirto rosso 70 cl', 'CT', 'BT', 6, false],
      ['Aperitivo rosso 1 l', 'CT', 'BT', 6, false], ['Limoncello 70 cl', 'CT', 'BT', 6, false],
    ],
  },
  {
    nome: 'Detergenza e pulizia', prefisso: 'DET', consumo: true, articoli: [
      ['Detersivo lavastoviglie 12 kg', 'PZ', 'PZ', 1, false], ['Brillantante lavastoviglie 10 kg', 'PZ', 'PZ', 1, false],
      ['Detergente sgrassatore 5 l', 'CT', 'PZ', 4, false], ['Disinfettante superfici 5 l', 'CT', 'PZ', 4, false],
      ['Detersivo piatti a mano 5 l', 'CT', 'PZ', 4, false], ['Candeggina 5 l', 'CT', 'PZ', 4, false],
      ['Detergente pavimenti 5 l', 'CT', 'PZ', 4, false], ['Spugne abrasive', 'CF', 'PZ', 10, false],
      ['Guanti in nitrile taglia M', 'CF', 'PZ', 100, false], ['Panni microfibra', 'CF', 'PZ', 10, false],
      ['Sapone mani 5 l', 'CT', 'PZ', 4, false],
    ],
  },
  {
    nome: 'Monouso e carta', prefisso: 'MON', consumo: true, articoli: [
      ['Buste per rifiuto umido compostabili', 'CT', 'ROT', 20, false], ['Sacchi neri per rifiuti 70x110', 'CT', 'ROT', 20, false],
      ['Buste per pranzo al sacco', 'CT', 'PZ', 500, false], ['Tovaglioli carta 33x33', 'CT', 'PZ', 2400, false],
      ['Tovaglioli carta 40x40 colorati', 'CT', 'PZ', 1600, false], ['Rotolo carta asciugamani', 'CT', 'ROT', 6, false],
      ['Pellicola trasparente 300 m', 'CT', 'ROT', 6, false], ['Carta alluminio 150 m', 'CT', 'ROT', 6, false],
      ['Bicchieri compostabili 200 ml', 'CT', 'PZ', 1000, false], ['Cannucce in carta', 'CT', 'PZ', 1000, false],
      ['Vaschette alluminio monoporzione', 'CT', 'PZ', 500, false], ['Carta forno in fogli', 'CT', 'PZ', 500, false],
      ['Tovagliette in carta', 'CT', 'PZ', 1000, false], ['Stuzzicadenti imbustati', 'CT', 'PZ', 1000, false],
    ],
  },
];
