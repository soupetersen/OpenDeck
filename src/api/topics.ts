export interface AlgoTopic {
  id: string;
  name: string;
  category: string;
}

// Curated X algorithmic topic catalog (from PinnedTimelinesManagementSheetQuery)
export const ALGO_TOPICS: AlgoTopic[] = [
  { id: '1925949722688126976', name: 'Technology', category: 'Tech' },
  { id: '1925953013547450368', name: 'Artificial Intelligence', category: 'Tech' },
  { id: '1925953040130953216', name: 'Software Development', category: 'Tech' },
  { id: '1925953169307189248', name: 'Robotics', category: 'Tech' },
  { id: '1925949744683114496', name: 'Science', category: 'Tech' },
  { id: '1925953141452718081', name: 'Space', category: 'Tech' },
  { id: '1925952916411564032', name: 'Startups', category: 'Business' },
  { id: '1925952876284727296', name: 'Stocks & Economy', category: 'Business' },
  { id: '1925949659857530880', name: 'Business & Finance', category: 'Business' },
  { id: '1925949693290295298', name: 'Crypto', category: 'Business' },
  { id: '1925949634972626944', name: 'News', category: 'News' },
  { id: '1925952771733262336', name: 'Politics', category: 'News' },
  { id: '1925950498420469760', name: 'Soccer', category: 'Sports' },
  { id: '1925949452197478400', name: 'Sports', category: 'Sports' },
  { id: '1925950530842464256', name: 'Basketball', category: 'Sports' },
  { id: '1925950746756800513', name: 'Formula 1', category: 'Sports' },
  { id: '1925951614067650560', name: 'NFL', category: 'Sports' },
  { id: '1925950783448576000', name: 'Esports', category: 'Gaming' },
  { id: '1925949766673797120', name: 'Gaming', category: 'Gaming' },
  { id: '1925949503837798401', name: 'Anime', category: 'Culture' },
  { id: '1925949788068909057', name: 'Movies & TV', category: 'Culture' },
  { id: '1925949604224196608', name: 'Music', category: 'Culture' },
  { id: '1925949898106540032', name: 'Art', category: 'Culture' },
  { id: '1925954681496322048', name: 'Design', category: 'Culture' },
  { id: '1925949876694556672', name: 'Memes', category: 'Culture' },
  { id: '1925954143472017408', name: 'Photography', category: 'Culture' },
  { id: '1925949812844769280', name: 'Travel', category: 'Lifestyle' },
  { id: '1925949835649126400', name: 'Food & Drink', category: 'Lifestyle' },
  { id: '1925949856834588672', name: 'Health & Fitness', category: 'Lifestyle' },
];
