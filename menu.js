'use strict';
/* Speisekarte Ristorante Roma, übernommen von restaurantroma.de/speisekarte (Stand 09.12.2026).
   Zeilenformat: Nr|Name|Allergene+Zusatzstoffe|Preis(e)|Beschreibung|Größen|Optionsgruppe */

const CATS = [
  { id: 'vor', name: 'Vorspeisen' },
  { id: 'suppe', name: 'Suppen', full: 'Hausgemachte Suppen' },
  { id: 'pizza', name: 'Pizza', full: 'Pizza aus unserem Holzofen', oven: true, sz: ['Klein (ca. 36 cm)', 'Groß (ca. 40 cm)'], note: 'Direkt auf Stein gebacken. Klein ca. 36 cm, groß ca. 40 cm.' },
  { id: 'nudeln', name: 'Nudeln', full: 'Nudelgerichte', note: 'Wahlweise mit Käse überbacken (+2,50 €).' },
  { id: 'forno', name: 'Überbacken', full: 'Überbackene Nudelgerichte aus unserem Holzofen', oven: true },
  { id: 'fleisch', name: 'Fleisch', full: 'Schnitzel- & Fleischgerichte', note: 'Frisch vom Metzger, hausgemacht und selbstgewürzt.' },
  { id: 'fisch', name: 'Fisch', full: 'Fischgerichte' },
  { id: 'kinder', name: 'Kinder', full: 'Kindergerichte bis 12 Jahre' },
  { id: 'salat', name: 'Salate', note: 'Wahlweise mit Joghurt- oder Kräuterdressing, serviert mit einer Portion Brot.' },
  { id: 'dessert', name: 'Desserts' },
  { id: 'drinks', name: 'Getränke', full: 'Alkoholfreie Getränke', note: 'Bier, Wein, Aperitifs und Heißgetränke findest du unter „Weitere Getränke“.' }
];

const RAW = {
vor: `
1|Gemischter Teller||7.50|Portion Oliven (6), milde Peperoni und Weichkäse
2|Burrata auf einem Ruccola Beet|f|9.50|mit frischen Tomaten, Oregano, Olivenöl, Balsamicosoße, Salz und Pfeffer
3|Schafskäse aus dem Holzofen||9.50|mit Tomaten, Zwiebeln, milde Peperoni und Olivenöl überbacken aus dem Holzofen
4|Toscana Schale aus dem Holzofen|f|8.50|mit frischen Tomaten, Paprika, Zwiebeln, Oliven, mariniert in Olivenöl, Salz, Pfeffer und Oregano
5|Caprese Salat||8.90|Mozzarella auf frischen Tomaten, Basilikum mit Oregano, Salz, Pfeffer und Balsamico abgeschmeckt
6|Kleiner Beilagensalat||5.90|mit hausgemachtem Kräuterdressing
7|Gemischter Vorspeisenteller||13.50|für 2 Personen
8|Gefüllte Teigröllchen|a,f|7.90|4 Stück (hausgemacht), gefüllt mit Weichkäse, dazu Tzatziki und frische Tomaten
14|Portion Pommes||4.50|
15|Panierter Weichkäse (2 Stück)||8.90|dazu Tzatziki, frische Tomaten
16|Hähnchen al Forno||7.90|mit Hähnchenstreifen scharf angebraten, cremiger Tomaten-Sahnesoße, Käse überbacken
`,
suppe: `
9|Nudelsuppe|a|4.50|
10|Zwiebelsuppe||4.50|
11|Gemüsesuppe||4.50|
12|Tortellini in Brühe|a|4.50|
13|Tomatensuppe||4.50|
`,
pizza: `
28|Portion Brot zum Essen|a,f|1.90|4 Stück
29|Pizzabrot|a,f|8.00|24 cm Ø, mit frischen Tomaten, Petersilie, Knoblauchöl, Weichkäse
30|Bruschetta (in Pizzaform)|a|8.50|24 cm Ø, mit frischen Tomaten, Zwiebeln, Knoblauchöl, Basilikum, Olivenöl
31|Pizzabrot|a,f,1|7.90|24 cm Ø, mit Käse, Knoblauchöl
32|Pizzabrot|a,f|6.90|24 cm Ø, mit Tomatensoße, Knoblauchöl
33|Pizza Margherita|a,f,1|13.50/15.90|Tomatensoße, Käse
34|Pizza Salami|a,f,1,2,3,5|13.90/16.90|Tomatensoße, Käse, Salami
35|Pizza Prosciutto|a,f,1,2,3|13.90/16.90|Tomatensoße, Käse, Formvorderschinken
36|Pizza Hawaii|a,f,1,2,3|14.90/17.90|Tomatensoße, Käse, Ananas, Formvorderschinken
37|Pizza Funghi|a,f,1|13.90/16.90|Tomatensoße, Käse, Champignons
38|Pizza Bolognese|a,f,1|14.90/17.90|Tomatensoße, Käse, Hackfleischsauce (hausgemacht)
39|Pizza Calzone|a,f,1,2,3,5|15.90/17.90|gefüllte Pizza mit Tomatensoße, Käse, Salami, Formvorderschinken, Champignons
40|Pizza Sardellen|a,b,d,f,k,1|14.90/16.90|Tomatensoße, Käse, Sardellen, Oliven, Knoblauchöl
41|Pizza Frutti di Mare|a,b,d,f,k,1|14.90/17.90|Tomatensoße, Käse, Meeresfrüchte, Knoblauchöl
42|Pizza Tonno|a,d,f,1|14.90/16.90|Tomatensoße, Käse, Thunfisch, Zwiebeln
43|Pizza 4 Stagioni|a,f,1,2,3,5|14.90/17.90|Tomatensoße, Käse, Salami, Formvorderschinken, Champignons, Artischocken
44|Pizza Sole|a,c,f,1,2,3|13.90/16.90|Tomatensoße, Käse, Ei, Champignons, Formvorderschinken, Bolognese
45|Pizza Prosciutto e Funghi|a,f,1,2,3|14.90/17.90|Tomatensoße, Käse, Champignons, Formvorderschinken
46|Pizza Parma|a,c,f,1,2,3,5|16.90/18.90|Tomatensoße, Käse, Parmaschinken, Parmesankäse, Rucola
47|Pizza Rustika|a,f,1,2,3,5|16.90/18.90|Tomatensoße, Käse, Salami, Champignons, Formvorderschinken
48|Pizza Vegetaria|a,f,1,6|16.50/17.90|Tomatensoße, Käse, Paprika, Champignons, Broccoli, Oliven
49|Pizza Desiderio|a,f,1,2,3,5|16.50/18.90|Tomatensoße, Käse, Paprika, Champignons, Formvorderschinken, Salami
50|Pizza Capricciosa|a,f,1,2,3,5|16.90/18.90|Tomatensoße, Käse, Ei, Champignons, Formvorderschinken, Salami
51|Pizza Diavolo (Teufelspizza)|a,f,1,6|15.90/18.90|Tomatensoße, Käse, Champignons, Paprika, Zwiebeln, scharfe Peperoni, Knoblauchöl, Oliven. Wahlweise mit Peperoniwurst oder Sucuk +2,50 €||diavolo
52|Pizza Lucana|a,b,d,f,1,2,3,4,6|15.90/18.50|Tomatensoße, Käse, Salami, Zwiebeln, Paprika, Kapern, Sardellen, Oliven
53|Pizza Italia|a,f,1,2,3,5,6|16.90/18.90|Tomatensoße, Käse, frische Tomaten, Salami, Mozzarella, Basilikum
54|Pizza alla Chef|a,f,1,6|15.90/17.90|Tomatensoße, Käse, Champignons, Paprika, Artischocken, Oliven, Peperoni (scharf)
55|Pizza Spezial|a,f,1,2,3,5,6|16.90/18.90|Tomatensoße, Käse, Salami, Zwiebeln, Formvorderschinken, Knoblauchöl, scharfe Peperoni, Oliven
56|Pizza Gorgonzola|a,f,1|15.50/17.90|Tomatensoße, Käse, Gorgonzola
57|Pizza a la Panna|a,f,1,2,3|17.90/19.90|Sahnesoße, Käse, Formvorderschinken, Hähnchenstreifen, Zwiebeln, Champignons, Knoblauchöl
58|Pizza Sucuk|a,f,1,2,3,5,6|15.90/17.90|Tomatensoße, Käse, Sucuk
59|Pizza Shrimps|a,b,d,f,k,1|15.90/17.50|Tomatensoße, Käse, Shrimps, Knoblauchöl
60|Pizza Texas|a,f,1,2,3,5|16.90/19.50|Tomatensoße, Käse, Hähnchenfleisch, Zwiebeln, Paprika, BBQ-Sauce
61|Pizza Popeye|a,b,d,f,k,1|14.90/16.90|Tomatensoße, Käse, Weichkäse, Spinat, Spiegelei, Knoblauchöl
62|Pizza Roma|a,b,d,f,k,1,2,3,5|15.50/17.90|Tomatensoße, Käse, Salami, Champignons, Thunfisch, Knoblauchöl
63|Pizza Peperoniwurst|a,f,1,2,3,5|15.90/17.90|Tomatensoße, Käse, Peperoniwurst
64|Pizza Prosciutto e Salami|a,f,1|14.90/16.90|Tomatensoße, Käse, Formvorderschinken, Salami
65|Pizza Hollandaise|a,f,1,2,3|16.90/19.50|Tomatensoße, Käse, Hähnchenfleisch, Sauce-Hollandaise, Zwiebeln, Broccoli
66|Pizza Pikante|a,f,1,2,3|16.90/19.50|Tomatensoße, Käse, Salami, Peperoniwurst, Zwiebeln, scharfe Peperoni, Knoblauchöl
67|Pizza Atlantic|a,b,d,f,1|16.90/18.90|Tomatensoße, Käse, frischer Lachs, frische Tomaten, Spinat
68|Pizza al Formaggi|a,f,1|15.90/17.90|4 verschiedene Käsesorten
69|Pizza Toscana|a,f,1|16.90/18.50|Tomatensoße, Käse, Salami, Formvorderschinken, Champignons, Zwiebeln
70|Pizza Pollo|a,f,1|16.90/18.50|Tomatensoße, Käse, Hähnchenfleisch, Zwiebeln, frische Tomaten
71|Pizza Caprese|a,f,1|16.50/17.90|Tomatensoße, Käse, frische Tomaten, Mozzarella, Basilikum
72|Pizza Mexico|a,f,1|15.50/17.90|Tomatensoße, Käse, Hackfleisch (100% Rind), Jalapenos, Mais
`,
nudeln: `
96|Rigatoni Arrabiata|a,c,f,l,6|15.90|mit Tomatensoße, Zwiebeln, milden Peperoni, frischen Tomaten, Knoblauchöl (scharf)||nudel
97|Spaghetti al Olio|a,c,f,6|15.50|mit Oliven, Olivenöl, milden Peperoni, frischen Tomaten, Knoblauchöl (pikant)||nudel
98|Rigatoni Vegetaria|a,c,f,l|15.90|mit Tomatensoße, Broccoli, Paprika, Champignons, Zwiebeln||nudel
99|Spaghetti Shrimps|a,b,c,d,f,l|16.50|mit Tomatensoße, Shrimps, Knoblauchöl||nudel
100|Spaghetti Napoli|a,c,f,l|14.90|mit Tomatensoße||nudel
101|Spaghetti Bolognese|a,c,f,l|16.90|mit Hackfleischsoße||nudel
102|Spaghetti Carbonara|a,c,f,2,3|16.90|mit Formvorderschinken, Sahnesoße, Ei||nudel
103|Spaghetti Vongole|a,b,c,d,f,l|16.50|mit Tomatensoße, 3 verschiedenen Muschelsorten, Knoblauchöl||nudel
104|Spaghetti Frutti di Mare|a,b,c,d,f,k,l|16.90|mit Tomatensoße, Meeresfrüchten, Knoblauchöl||nudel
105|Rigatoni Pollo|a,f,2,5|16.90|mit Champignon-Sahnesoße, Hähnchenfleisch, Brokkoli, Knoblauchöl||nudel
106|Spaghetti Gorgonzola|a,c,f|15.90|mit Gorgonzola-Käse||nudel
107|Spaghetti alla Chef|a,b,c,d,f,k,l|17.90|mit frischem Lachs, Tomaten-Sahnesoße, Knoblauchöl||nudel
108|Spaghetti con Rucola e Pomodori|a,c,f|15.90|Tomatensahnesoße, frischer Rucola, Parmesankäse||nudel
109|Rigatoni Napoli|a,c,f,l|15.50|mit Tomatensoße||nudel
110|Rigatoni Bolognese|a,c,f,l|16.90|mit Hackfleischsoße||nudel
111|Rigatoni al Formaggi|a,c,f,1|16.50|mit 4 verschiedenen Käsesorten||nudel
112|Rigatoni Crema|a,c,f,2,3,l|14.90|mit Sahnesoße und Knoblauchöl||nudel
113|Rigatoni Broccoli e Crema|a,c,f,1|14.50|mit Broccoli, Knoblauch, Tomaten-Sahnesoße||nudel
114|Tris di Pasta alla Panna|a,c,f,2,3|14.90|3 verschiedene Nudelsorten, Formvorderschinken, Sahnesoße||nudel
115|Tagliatelle Bolognese|a,c,f,l|16.50|mit Hackfleischsoße||nudel
116|Tagliatelle Bella Italia|a,c,f,l|14.90|Bolognese, Erbsen, Champignons, Tomaten-Sahnesoße||nudel
117|Tortellini alla Panna|a,c,f,2,3|16.50|mit Formvorderschinken, Sahnesoße||nudel
118|Tortellini Carbonara|a,c,f,2,3|16.90|mit Formvorderschinken, Sahnesoße, Ei||nudel
119|Tortellini Bolognese|a,c,f,l|16.90|mit Hackfleischsoße||nudel
120|Tortellini Napoli|a,c,f,l|15.90|mit Tomatensoße||nudel
121|Tortellini Primavera|a,c,f,l|15.90|mit Hackfleischsoße, Champignons, Erbsen, Tomaten-Sahnesoße||nudel
801|Veggie Tortellini (gefüllt mit Ricotta & Spinat)|a,c,f|14.90|mit Tomatensoße, Broccoli, Champignons, Paprika||nudel
802|Veggie Tortellini alla Panna (gefüllt mit Ricotta & Spinat)|a,c,f|13.90|mit Champignon-Sahnesoße, Knoblauchöl||nudel
803|Tagliatelle Lachs|a,b,c,d,f|17.90|mit frischem Lachs, Tomaten-Sahnesoße, Knoblauchöl||nudel
804|Gnocchi Gorgonzola|a,c,f|15.90|mit Gorgonzola||nudel
805|Gnocchi Napoli|a,c,f,l|15.50|mit Tomatensoße||nudel
806|Gnocchi Bolognese|a,c,f,l|16.50|mit Hackfleischsoße||nudel
807|Rigatoni Pesto|a,c,f,l|15.90|mit frischem Pesto, gebratenen Hähnchenstreifen in Pesto-Sahnesoße, Knoblauchöl, Parmesanflocken||nudel
808|Spaghetti Pikante|a,c,f,l|16.90|mit gebratenen Hähnchenstreifen in einer pikanten Tomaten-Sahnesoße, Zwiebeln, Chili, Knoblauchöl||nudel
`,
forno: `
124|Spaghetti al Forno|a,c,f,l,1|15.50|Tomaten-Sahnesoße mit Bolognese
125|Lasagne|a,c,f,l,1|16.90|(hausgemacht) Rinderhackfleisch
126|Tris di Pasta al Forno|a,c,f,l,1,2,3|15.90|Rigatoni, Tagliatelle, Spaghetti mit Bolognese, Sahnesoße, Formvorderschinken
127|Combinazione|a,c,f,1|16.50|Rigatoni, Lasagne, Tortellini
128|Tortellini al Forno|a,c,f,1|15.90|Tomaten-Sahnesoße||tortellini
129|Rigatoni al Forno|a,c,f,1|15.50|Tomaten-Sahnesoße
131|Tagliatelle al Forno|a,c,f,l,1,2,3|15.50|mit Bolognese, Erbsen, Champignons, Formvorderschinken, Tomaten-Sahnesoße
132|Gnocchi al Forno|a,c,f,1|15.90|Spezielle Teigware aus Kartoffeln, Bolognese, Tomaten-Sahnesoße
133|Nudelgratin|a,c,f,1|16.50|Rigatoni, Knoblauch-Sahnesoße mit gebratenen Hähnchenstreifen, Brokkoli
134|Rigatoni Polo al Forno|a,c,f,1|15.50|Tomaten-Sahnesoße mit gebratenen Hähnchenstreifen, Mais
135|Rigatoni Hollandaise|a,c,f,1|14.90|Tomaten-Hollandaise-Soße mit Shrimps, Knoblauchöl
`,
fleisch: `
151|Schnitzel Wiener Art|a,f|19.90|2 Stück, frisch paniert, vom Schwein oder Hähnchen, mit Pommes + Beilagensalat. Auf Wunsch mit Soße oder Champignons gegen Aufpreis||schnitzel
150|Schweinesteak gegrillt|a,f|19.90|3 Filets mit Pommes, Tzatziki + Beilagensalat
154|Fleischspieße|a,f|20.50|Zwei Fleischspieße zart gegrillt mit Pommes, Tzatziki + Beilagensalat
155|Rumpsteak mit Kräuterbutter|a,f|28.90|350 g Rohgewicht, mit Pommes, Tzatziki + Beilagensalat
156|Bistecca alla Cipolla|a,f|29.50|Rumpsteak 350 g Rohgewicht, mit gebratenen Paprika & Zwiebeln, Pommes, Tzatziki + Beilagensalat
157|Mix Teller|a,f|29.90|1/2 Rumpsteak, 1 Fleischspieß, 1 Schweinesteak mit Pommes, Tzatziki + Beilagensalat
158|Rumpsteak|a,f|29.50|350 g Rohgewicht, mit gebratenen Zwiebeln, Kroketten, Tzatziki + Beilagensalat
161|Rumpsteak|a,f|29.90|350 g Rohgewicht, mit Champignon-Sahnesoße, Pommes + Beilagensalat
162|Hähnchensteak gegrillt|a,f|19.90|2 Filets mit Pommes, Tzatziki + Beilagensalat
165|Hähnchensteak gegrillt|a,f|21.90|2 Filets mit Grillgemüse, gebratenen Champignons, Zwiebeln, Paprika, Pommes, Tzatziki + Beilagensalat
163|Hähnchenspieße gegrillt|a,f|19.90|2 Spieße mit Pommes, Tzatziki + Beilagensalat
164|Rinderleber gegrillt|a,f|19.50|mit geschmorten Zwiebeln und Champignons, Pommes, Tzatziki + Beilagensalat
`,
fisch: `
179|Calamari natur gegrillt||21.90|drei Calamaris natur, gebraten in Knoblauch und Olivenöl, dazu gemischter Salat
180|Calamari paniert|b,d,k,f|17.90|12 gebackene Tintenfischringe, dazu gemischter Salat
181|Riesen Garnelen gegrillt|b,d,k,f|22.90|8 Stück, gebraten in Knoblauch und Olivenöl, dazu gemischter Salat
182|Pangasiusfilet (paniert)|b,d,k,f|17.90|in Champignon-Sahnesoße, Pommes, dazu gemischter Salat
`,
kinder: `
200|Spaghetti Asterix|a,c,f|6.50|Kinderportion Spaghetti mit Bolognese
201|Rigatoni Mickey Mouse|a,c,f|6.00|Kinderportion Rigatoni in Tomatensoße
203|Kinder Schnitzel paniert|a,c,f|9.50|mit kleiner Pommes
204|Chicken Nuggets|a,c,f|8.50|5 Stück, mit Pommes
`,
salat: `
220|Grüner Salat|f|9.50|||dressing
221|Gemischter Salat|f|11.90|||dressing
222|Caprese Salat|f|8.50|mit frischen Tomaten, Mozzarella, Basilikum, Olivenöl und Balsamico||dressing
224|Italia Salat|f,2,3,4|14.90|gemischter Salat, Ei, Käse, Formvorderschinken||dressing
225|Burrata Salat||9.50|Burrata auf einem Ruccola Beet, mit frischen Tomaten, Oregano, Olivenöl, Balsamicosoße, Salz und Pfeffer||dressing
228|Nizza Salat|f,2,3,4,6|15.90|mit Käse, Formvorderschinken, Ei, Thunfisch und Oliven||dressing
229|Pisa Salat|f,k,b,d,2,3,4,6|15.90|mit Käse, Formvorderschinken, Thunfisch, Sardellen, Peperoni (mild), Oliven||dressing
230|Gemischter Salat|f|13.90|mit Mozzarella und Weichkäse||dressing
231|Shrimps Salat|f,2,3,4|14.90|gemischter Salat mit Formvorderschinken, angebratenen Shrimps, Käse und gekochtem Ei||dressing
232|Bauernsalat|f,6|15.90|mit Tomaten, Gurken, Zwiebeln, Weichkäse, Peperoni, Oliven und Olivenöl||dressing
233|Frutti di Mare Salat|f,b,d,k|15.90|gemischter Salat mit Meeresfrüchten||dressing
235|Hähnchen Salat|f|16.90|mit frisch gebratenen Hähnchenstreifen und Zwiebeln||dressing
236|Thunfisch Salat|d,f,6|15.50|gemischter Salat mit Käse, Thunfisch, Ei und Oliven||dressing
`,
dessert: `
d1|Tiramisu||5.50|ohne Alkohol und ohne Ei
d2|Panna Cotta||5.00|ohne Gelatine, mit hausgemachter Erdbeersoße, mit frischen Früchten dekoriert
d3|Nutella Pizza (24 cm Ø)||8.50|mit hausgemachtem Brot aus dem Holzofen, mit Nutella und Puderzucker dekoriert
d4|Kugel Eis||2.00|Erdbeere, Vanille oder Schokolade||eis
d5|Affogato al caffé||3.90|Heißer Espresso trifft auf Vanilleeis
`,
drinks: `
599|Wasser (Still oder Sprudel)||2.90/3.50||0,2 l/0,4 l|wasser
600|Wasser Karaffe mit frischer Zitrone||3.90/5.90||0,5 l/1,0 l|
602|Coca Cola|1,10|3.90/4.90||0,2 l/0,4 l|
604|Coca Cola Zero|1,10|3.90/4.90||0,2 l/0,4 l|
606|Fanta|10|3.90/4.90||0,2 l/0,4 l|
608|Mezzo-Mix|1,10|3.90/4.90||0,2 l/0,4 l|
610|Sprite|10|3.90/4.90||0,2 l/0,4 l|
612|Bitter Lemon|11|3.90/4.90||0,2 l/0,4 l|
614|Apfelschorle||3.90/4.90||0,2 l/0,4 l|
616|Orangenschorle||3.90/4.90||0,2 l/0,4 l|
618|Orangensaft||4.20/4.90||0,2 l/0,4 l|
620|Apfelsaft||3.90/4.90||0,2 l/0,4 l|
621|Eistee Zitrone oder Pfirsich||3.90/4.90||0,2 l/0,4 l|eistee
`
};

/* Auswahlgruppen: l = Titel, req = Pflicht, multi = Mehrfachauswahl, c = [Label, Aufpreis] */
const OPTS = {
  nudel: [{ l: 'Extra', multi: true, c: [['mit Käse überbacken', 2.5]] }],
  diavolo: [{ l: 'Wurst (wahlweise)', c: [['mit Peperoniwurst', 2.5], ['mit Sucuk', 2.5]] }],
  tortellini: [{ l: 'Füllung', req: true, c: [['Fleisch', 0], ['Ricotta / Spinat', 0]] }],
  schnitzel: [
    { l: 'Fleisch', req: true, c: [['Schwein', 0], ['Hähnchen', 0]] },
    { l: 'Soße oder Extra', multi: true, c: [['Rahmsoße', 3.5], ['Jägersoße', 3.9], ['Gorgonzolasoße', 3.9], ['Bolognesesoße', 3.9], ['Champignon-Rahmsoße', 3.5], ['Ungarische Soße', 3.5], ['Gebratene Champignons', 3.5]] }
  ],
  dressing: [{ l: 'Dressing', req: true, c: [['Joghurt-Dressing', 0], ['Kräuter-Dressing', 0]] }],
  eis: [{ l: 'Sorte', req: true, c: [['Erdbeere', 0], ['Vanille', 0], ['Schokolade', 0]] }],
  wasser: [{ l: 'Sorte', req: true, c: [['Still', 0], ['Sprudel', 0]] }],
  eistee: [{ l: 'Sorte', req: true, c: [['Zitrone', 0], ['Pfirsich', 0]] }]
};

const LEGEND_ZUSATZ = { 1: 'mit Farbstoff', 2: 'mit Konservierungsstoff', 3: 'mit Antioxidationsmittel', 4: 'geschwefelt', 5: 'mit Geschmacksverstärker', 6: 'geschwärzt', 7: 'mit Phosphat', 9: 'mit Süßungsmittel' };
const LEGEND_ALLERG = { a: 'Weizen', b: 'Krebstiere', c: 'Eier', d: 'Fische', e: 'Erdnüsse', f: 'Milch/Laktose', g: 'Pistazien', h: 'Haselnüsse', i: 'Senf', j: 'Sesamsamen', k: 'Weichtiere', l: 'Sellerie' };

/* Nur vor Ort, nicht online bestellbar */
const DRINKS_ONSITE = [
  { t: 'Bier vom Fass', r: [['641 Licher Pils', '0,33 l 3,90 · 0,4 l 5,20'], ['643 Cola-Bier (1,10)', '0,33 l 3,90 · 0,4 l 5,20'], ['644 Radler', '0,33 l 3,90 · 0,4 l 5,20']] },
  { t: 'Flaschenbiere', r: [['642 Franziskaner Weizen alkoholfrei', '0,5 l 5,50'], ['645 Franziskaner Kristallweizen', '0,5 l 5,50'], ['647 Alkoholfreies Bier', '0,33 l 4,20'], ['648 Franziskaner Weizen dunkel', '0,5 l 5,50']] },
  { t: 'Apfelwein (regional aus Hessen)', r: [['Apfelwein', '0,25 l 3,00 · 0,5 l 4,50']] },
  { t: 'Warme Getränke', r: [['661 Espresso / Espresso Macchiato (1)', '2,00 / 2,90'], ['662 Tasse Kaffee (1)', '3,00'], ['670 Cappuccino (1)', '3,50'], ['671 Latte Macchiato (1)', '3,90'], ['663 Milchkaffee (1)', '3,50'], ['664 Schwarztee (Grey oder Classic)', '3,20'], ['665 Pfefferminztee', '3,20'], ['666 Kamillentee', '3,20'], ['667 Früchtetee', '3,20']] },
  { t: 'Offene Weißweine', r: [['551 Frascati (trocken)', '0,2 l 6,00 · 0,5 l 10,00 · 1,0 l 18,00'], ['552 Frizzantino (süß)', '0,2 l 6,00 · 0,5 l 10,00 · 1,0 l 17,50'], ['553 Orvieto (herb / halbtrocken)', '0,2 l 6,00 · 0,5 l 10,00 · 1,0 l 18,00'], ['555 Lugana (trocken)', '0,2 l 6,50 · 0,5 l 11,50 · 1,0 l 19,50'], ['556 Riesling (trocken)', '0,2 l 6,00 · 0,5 l 10,00 · 1,0 l 19,00'], ['Chardonnay (trocken)', '0,2 l 6,50 · 0,5 l 12,00 · 1,0 l 21,00']] },
  { t: 'Offene Rotweine', r: [['557 Lambrusco (süß)', '0,2 l 5,50 · 0,5 l 9,50 · 1,0 l 17,00'], ['558 Barbera (trocken)', '0,2 l 6,00 · 0,5 l 10,00 · 1,0 l 19,00'], ['559 Chianti (mild)', '0,2 l 6,50 · 0,5 l 11,50 · 1,0 l 19,50'], ['560 Valpolicella (mild / lieblich)', '0,2 l 6,00 · 0,5 l 11,00 · 1,0 l 19,00'], ['561 Merlot (trocken)', '0,2 l 6,50 · 0,5 l 11,50 · 1,0 l 19,50'], ['Primitivo (trocken)', '0,2 l 6,50 · 0,5 l 12,00 · 1,0 l 21,00'], ['Rosé (trocken)', '0,2 l 5,50 · 0,5 l 9,50 · 1,0 l 20,00']] },
  { t: 'Shots', r: [['505 Ramazzotti (mit Eis und Zitrone)', '2,50'], ['507 Sambuca', '1,50'], ['509 Fernet Branca', '2,00'], ['511 Jägermeister', '2,00'], ['515 Ouzo', '1,50'], ['517 Wodka Melone', '1,50'], ['510 Grappa', '2,50']] },
  { t: 'Aperitifs', r: [['Aperol', '6,90'], ['Lillet', '7,50'], ['Limoncello Spritz', '6,90'], ['Hugo', '6,90'], ['Sarti', '6,90']] }
];

const MENU = [];
const BYID = {};
CATS.forEach(c => {
  (RAW[c.id] || '').trim().split('\n').forEach(line => {
    if (!line.trim()) return;
    const f = line.split('|');
    const prices = f[3].split('/').map(Number);
    const sizes = prices.length > 1 ? (f[5] ? f[5].trim().split('/') : (c.sz || ['Klein', 'Groß'])) : [''];
    const codes = (f[2] || '').split(',').map(s => s.trim()).filter(Boolean);
    const name = f[1].trim();
    const it = {
      id: c.id + f[0], nr: /^\d+$/.test(f[0]) ? f[0] : '', cat: c.id, name, prices, sizes,
      allergens: codes.filter(x => /^[a-z]$/.test(x)), additives: codes.filter(x => /^\d+$/.test(x)),
      desc: (f[4] || '').trim(), opts: OPTS[(f[6] || '').trim()] || [],
      oven: !!c.oven || /Holzofen|Nutella Pizza|Forno/i.test(name)
    };
    MENU.push(it); BYID[it.id] = it;
  });
});
