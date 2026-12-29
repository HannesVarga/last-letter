import type { Category } from './pack.ts'

/**
 * Answers that count, but that nobody would think of first: Niels Bohr really
 * was a goalkeeper. The computer and the "you could have said" list leave them out.
 */
export const MISFITS: Partial<Record<Category, ReadonlySet<string>>> = {
  footballers: new Set([
    'Albert Camus', 'Niels Bohr', 'Sean Connery', 'Viktor Orbán', 'Elie Wiesel', 'Jason Statham', 'Javier Milei', 'Julio Iglesias', 'Ahmad ibn Billah', 'Joao Grimaldo',
    'Gianni Infantino', 'Percy Liza', 'Boyko Borissov', 'Edvard Beneš', 'Charles Scott Sherrington', 'Veronica Guerin', 'Terry Crews', 'Jo Nesbø', 'O. J. Simpson', 'Maria Mitchell', 'Hrant Dink',
  ]),
  actors: new Set([
    'Donald Trump', 'William Shakespeare', 'Pablo Picasso', 'Rabindranath Tagore', 'Salvador Dalí', 'Pope Francis', 'Molière', 'Walt Disney', 'Gabriel García Márquez', 'Fidel Castro',
    'Albert Camus', 'Mikhail Gorbachev', 'Benito Mussolini', 'Simone de Beauvoir', 'John Lennon', 'Bob Dylan', 'Louis XIV of France', 'Pelé', 'Taylor Swift', 'Louis Armstrong',
    'Diego Maradona', 'Anna Netrebko', 'Bertolt Brecht', 'Hebe Camargo', 'Jim Morrison', 'Agnez Mo', 'Paul McCartney', 'Maya Angelou', 'Stephen King', 'Édith Piaf', 'Justin Trudeau',
    'David Beckham', 'Leonid Brezhnev', 'Kim Jong-il', 'Richard Dawkins', 'Francisco Franco', 'Edmund Hillary', 'Leonard Cohen', 'Salman Rushdie', 'Serena Williams', 'Valery Leontiev',
    'Emma Goldman', 'Vladimir Mayakovsky', 'George Harrison', 'Jean Cocteau', 'Zlatan Ibrahimović', 'Johnny Cash', 'Fernando Alonso', 'Luciano Pavarotti', 'Lech Kaczyński', 'Lila Downs',
    'LeBron James', 'Harold Pinter', 'Wole Soyinka', 'Yukio Mishima', 'Mike Tyson', 'Eva Perón', 'Guillaume Apollinaire', 'Harper Lee', 'Dario Fo', 'Max Verstappen', 'Charles Bukowski',
    'Seamus Heaney', 'Steve Wozniak', 'Eugène Ionesco', 'Sándor Petőfi', 'Jimmie Johnson', 'Slavoj Žižek', 'Miles Davis', 'Camilo José Cela', 'Chester Bennington', 'Arundhati Roy',
    'Harry Houdini', 'Alice Walker', 'Ichirō Mizuki', 'Carles Puigdemont', 'Anthony Bourdain', 'Steffi Graf', 'Maria Callas', 'David Attenborough', 'Marcel Duchamp', 'Colette',
    'Norodom Sihanouk', 'Brian May', 'Carlo Ancelotti',
  ]),
  movies: new Set(['Liv and Maddie', 'Rock Dog', 'Go, Dog. Go!', 'Bad Cat', 'As Aventuras de Gui & Estopa', 'Eurovision Song Contest']),
  artists: new Set(['Grand Theft Auto VI', 'The Walt Disney Company', 'Barack Obama', 'Donald Trump']),
  // Tiny places that a few keen writers have described in a hundred languages.
  cities: new Set(['Kurów', 'Uetersen', 'Šiprage', 'Osasco', 'Trojany', 'Monte Águila', 'Końskowola', 'Łobez', 'Bochotnica', 'Đồng Hới', 'Moshchena', 'Paltoga', 'Montsoreau', 'Siligo', 'Monzón', 'Almazán']),
  brands: new Set([
    'Pornhub', 'XVideos', 'XNXX', 'XHamster', 'xHamster', 'OnlyFans', 'Playboy', 'RedTube', 'YouPorn', 'MediaWiki', 'Donkervoort', 'Creative Commons', 'Wayback Machine', 'East India Company',
    'Dutch East India Company', 'Oxford English Dictionary', 'Voice of America', 'TV Azteca', 'Televisa',
  ]),
  // Words from a biology book, and early humans.
  animals: new Set([
    'Vertebrate', 'Chordate', 'Arthropod', 'Cetacean', 'Passerine', 'Nematode', 'Invertebrate', 'Crocodylia', 'Gastropod', 'Murid', 'Echinoderm', 'Corvid', 'Annelid', 'Odd-toed Ungulate',
    'Monotreme', 'Earless Seal', 'Ants, Bees, Wasps and Sawflies', 'Tetrapod', 'Columba', 'Cephalopod', 'Pavo', 'Scaled Reptiles', 'Ray-finned Fishes', 'Old World Flycatcher', 'Capra',
    'Homo', 'Homo Habilis', 'True Foxes', 'True Owls', 'Equus', 'Anser', 'Passer', 'Hemipteran', 'Decapod', 'Simian', 'Comb Jellies', 'Felis', 'Oceanic Dolphin', 'Hyraxes', 'Raccoons',
    'Ovis', 'Sciurus', 'Carideans', 'Camels', 'Microbat', 'Tunicate', 'Accipiter', 'Amniote', 'Hexapods', 'Aquila', 'Deuterostome', 'Tapeworms', 'Rotifer', 'Lobe-finned Fishes',
    'Cephalochordate', 'Bryozoan', 'Hemichordate', 'Cro-Magnon Man', 'Longclaws', 'Protostome', 'Net-winged Insects', 'Phalacrocorax', 'Heidelberg Man', 'Ibises and Spoonbills',
    'Brachiopod', 'Ursus', 'Bilaterian', 'Pterygotan', 'Placental Mammals', 'Barn Owls', 'Therians', 'Chelicerates', 'Spermophilus', 'Anas', 'Manis', 'Water Striders', 'Crinoid',
    'Homo Ergaster', 'Denisovan', 'Homo Floresiensis', 'Windscorpions', 'Stoneflies', 'Naja', 'Katydids', 'Archosaur', 'Phasmatodea', 'Eared Seal', 'Brush-footed Butterfly', 'True Toad',
    'Australopithecus', 'Anopheles', 'Poultry',
  ]),
  games: new Set(['Akinator', 'Lichess', 'kakuro', 'GCompris', 'Travian Kingdoms', 'Duolingo', 'AlphaGo', 'Chess.com', 'Second Life', 'Mario']),
}
