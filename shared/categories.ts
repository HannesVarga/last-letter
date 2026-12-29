import type { Category, Choice } from './pack.ts'

export interface CategoryInfo {
  id: Category
  label: string
  /** "a footballer", used in prompts. */
  one: string
  /** "footballers", used in messages. */
  many: string
  blurb: string
  proof: { label: string; placeholder: string }
}

export const CATEGORY_INFO: Record<Category, CategoryInfo> = {
  footballers: {
    id: 'footballers', label: 'Footballers', one: 'a footballer', many: 'footballers',
    blurb: 'Past and present, nicknames too',
    proof: { label: 'A club or national team they played for', placeholder: 'e.g. Ajax' },
  },
  actors: {
    id: 'actors', label: 'Actors & actresses', one: 'an actor', many: 'actors',
    blurb: 'Film and TV, worldwide',
    proof: { label: 'A movie or series they appeared in', placeholder: 'e.g. The Bridge' },
  },
  movies: {
    id: 'movies', label: 'Movies & series', one: 'a movie or series', many: 'titles',
    blurb: 'Original and translated titles',
    proof: { label: 'A character, cast member or director', placeholder: 'e.g. Kevin McCallister' },
  },
  games: {
    id: 'games', label: 'Video games', one: 'a video game', many: 'games',
    blurb: 'Every console, old and new',
    proof: { label: 'Who made it, or what it is played on', placeholder: 'e.g. Nintendo Switch' },
  },
  brands: {
    id: 'brands', label: 'Brands & companies', one: 'a brand or company', many: 'brands',
    blurb: 'Shops, cars, snacks, tech',
    proof: { label: 'Something they make or sell', placeholder: 'e.g. running shoes' },
  },
  animals: {
    id: 'animals', label: 'Animals', one: 'an animal', many: 'animals',
    blurb: 'Wild, tame and extinct',
    proof: { label: 'What kind of animal it is', placeholder: 'e.g. a small African deer' },
  },
  countries: {
    id: 'countries', label: 'Countries', one: 'a country', many: 'countries',
    blurb: 'All 197, in many languages',
    proof: { label: 'Its capital city', placeholder: 'e.g. Stockholm' },
  },
  capitals: {
    id: 'capitals', label: 'Capital cities', one: 'a capital city', many: 'capitals',
    blurb: 'National capitals only',
    proof: { label: 'The country it is the capital of', placeholder: 'e.g. Sweden' },
  },
  cities: {
    id: 'cities', label: 'Cities', one: 'a city', many: 'cities',
    blurb: 'Big or well known, worldwide',
    proof: { label: 'The country it is in', placeholder: 'e.g. Norway' },
  },
  artists: {
    id: 'artists', label: 'Music artists', one: 'a music artist', many: 'artists',
    blurb: '50,000+ monthly Spotify listeners',
    proof: { label: 'One of their songs or albums', placeholder: 'e.g. Dancing On My Own' },
  },
}

/** What the category picker shows for each choice. */
export const CHOICE_INFO: Record<Choice, { label: string; blurb: string }> = {
  ...CATEGORY_INFO,
  surprise: { label: 'Surprise me', blurb: 'Another random one every game' },
}
