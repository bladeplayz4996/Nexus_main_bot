// Curated local fallback questions and expanded original question bank.
import { extraTrivia, riddles } from './trivia_expansion.js';
const q = (category, prompt, correct, wrong, explanation) => ({
  category,
  prompt,
  correct,
  options: [correct, ...wrong],
  explanation
});

const originalTrivia = [
  q(
    'Space',
    'Which planet is known as the Red Planet?',
    'Mars',
    ['Venus', 'Jupiter', 'Mercury'],
    'Iron oxide on its surface gives Mars its reddish color.'
  ),
  q(
    'Space',
    'Which planet is closest to the Sun?',
    'Mercury',
    ['Earth', 'Venus', 'Mars'],
    'Mercury is the innermost planet of the Solar System.'
  ),
  q(
    'Geography',
    'What is the capital of Japan?',
    'Tokyo',
    ['Kyoto', 'Seoul', 'Osaka'],
    'Tokyo is Japan’s capital.'
  ),
  q('Mathematics', 'How many sides does a hexagon have?', '6', ['5', '7', '8'], 'Hexa- means six.'),
  q(
    'Science',
    'Which gas do plants absorb for photosynthesis?',
    'Carbon dioxide',
    ['Oxygen', 'Helium', 'Nitrogen'],
    'Photosynthesis uses carbon dioxide, water and light.'
  ),
  q(
    'Geography',
    'Which is the largest ocean?',
    'Pacific Ocean',
    ['Atlantic Ocean', 'Indian Ocean', 'Arctic Ocean'],
    'The Pacific has the largest surface area.'
  ),
  q(
    'Science',
    'Which element has the chemical symbol Fe?',
    'Iron',
    ['Fluorine', 'Francium', 'Silver'],
    'Fe comes from the Latin word ferrum.'
  ),
  q(
    'Nature',
    'What is the fastest land animal?',
    'Cheetah',
    ['Lion', 'Pronghorn', 'Horse'],
    'Cheetahs are exceptionally fast over short distances.'
  ),
  q(
    'Mathematics',
    'How many minutes are in three hours?',
    '180',
    ['120', '150', '210'],
    'Three hours × 60 minutes = 180 minutes.'
  ),
  q(
    'Music',
    'Which instrument has keys, pedals and strings?',
    'Piano',
    ['Flute', 'Trumpet', 'Clarinet'],
    'Piano keys trigger hammers that strike strings.'
  ),
  q('Mathematics', 'What is the square root of 144?', '12', ['10', '14', '16'], '12 × 12 = 144.'),
  q(
    'Space',
    'Which planet is famous for its prominent rings?',
    'Saturn',
    ['Mars', 'Earth', 'Venus'],
    'Saturn’s spectacular rings are mostly ice and rock.'
  ),
  q(
    'Geography',
    'What is the largest country by land area?',
    'Russia',
    ['Canada', 'China', 'Brazil'],
    'Russia covers the largest land area of any country.'
  ),
  q(
    'Science',
    'How many chambers does the human heart have?',
    '4',
    ['2', '3', '6'],
    'Two atria and two ventricles make four chambers.'
  ),
  q(
    'Nature',
    'What is a group of lions commonly called?',
    'Pride',
    ['Herd', 'School', 'Flock'],
    'A lion social group is called a pride.'
  ),
  q(
    'Technology',
    'What does CPU stand for?',
    'Central Processing Unit',
    ['Computer Power Utility', 'Central Program User', 'Core Processing Update'],
    'The CPU executes instructions.'
  ),
  q(
    'Technology',
    'What does HTML stand for?',
    'HyperText Markup Language',
    ['High Transfer Machine Language', 'Hyperlink Text Media Logic', 'Human Text Management Layer'],
    'HTML structures web documents.'
  ),
  q(
    'Mathematics',
    'What is 15 × 8?',
    '120',
    ['105', '110', '130'],
    '15 multiplied by eight equals 120.'
  ),
  q(
    'Geography',
    'Which continent contains the Sahara Desert?',
    'Africa',
    ['Asia', 'Australia', 'Europe'],
    'The Sahara stretches across northern Africa.'
  ),
  q(
    'Science',
    'At sea-level standard pressure, water freezes at what Celsius temperature?',
    '0°C',
    ['10°C', '32°C', '100°C'],
    'Pure water freezes at 0°C at standard pressure.'
  ),
  q(
    'Nature',
    'Which animal is a mammal?',
    'Dolphin',
    ['Shark', 'Octopus', 'Penguin'],
    'Dolphins breathe air and nurse their young.'
  ),
  q(
    'Space',
    'What is the name of Earth’s natural satellite?',
    'Moon',
    ['Titan', 'Europa', 'Phobos'],
    'The Moon orbits Earth.'
  ),
  q(
    'Science',
    'Which organ pumps blood around the body?',
    'Heart',
    ['Lungs', 'Liver', 'Kidneys'],
    'Heart contractions circulate blood.'
  ),
  q(
    'Geography',
    'Which country has the city of Jaipur?',
    'India',
    ['Nepal', 'Sri Lanka', 'Bangladesh'],
    'Jaipur is the capital of Rajasthan, India.'
  ),
  q('Mathematics', 'What is 25% of 80?', '20', ['15', '25', '40'], 'One quarter of 80 equals 20.'),
  q(
    'Language',
    'Which word is an adjective?',
    'Bright',
    ['Run', 'Table', 'Quickly'],
    'Bright describes a noun.'
  ),
  q(
    'Technology',
    'What does URL stand for?',
    'Uniform Resource Locator',
    ['Universal Routing Link', 'User Resource Login', 'Unified Runtime Language'],
    'A URL identifies and locates a resource.'
  ),
  q(
    'Nature',
    'Which type of animal is a frog?',
    'Amphibian',
    ['Reptile', 'Mammal', 'Fish'],
    'Frogs are amphibians.'
  ),
  q(
    'Music',
    'How many strings does a standard violin have?',
    '4',
    ['3', '5', '6'],
    'A standard violin has four strings.'
  ),
  q(
    'Space',
    'What is the largest planet in our Solar System?',
    'Jupiter',
    ['Saturn', 'Neptune', 'Earth'],
    'Jupiter is the largest planet by diameter and mass.'
  ),
  q(
    'Science',
    'Which element has the symbol Au?',
    'Gold',
    ['Silver', 'Copper', 'Aluminum'],
    'Au is derived from aurum, Latin for gold.'
  ),
  q(
    'Geography',
    'What is the capital of Australia?',
    'Canberra',
    ['Sydney', 'Melbourne', 'Perth'],
    'Canberra is Australia’s capital.'
  ),
  q(
    'Mathematics',
    'What is the next prime number after 7?',
    '11',
    ['8', '9', '10'],
    'The next integer divisible only by 1 and itself is 11.'
  ),
  q(
    'Nature',
    'What do bees collect from flowers to make honey?',
    'Nectar',
    ['Sand', 'Sapwood', 'Leaves'],
    'Honey bees process flower nectar into honey.'
  ),
  q(
    'Technology',
    'Which of these is a programming language?',
    'Python',
    ['PNG', 'HTTP', 'JPEG'],
    'Python is a general-purpose programming language.'
  ),
  q(
    'Science',
    'What force keeps planets in orbit?',
    'Gravity',
    ['Friction', 'Magnetism', 'Surface tension'],
    'Gravitational attraction keeps planets in their orbits.'
  ),
  q(
    'Geography',
    'Which ocean lies between Africa and Australia?',
    'Indian Ocean',
    ['Pacific Ocean', 'Arctic Ocean', 'Atlantic Ocean'],
    'The Indian Ocean lies between those continents.'
  ),
  q(
    'Mathematics',
    'How many degrees are in a right angle?',
    '90',
    ['45', '180', '360'],
    'A right angle measures 90 degrees.'
  ),
  q(
    'Nature',
    'Which bird is unable to fly?',
    'Ostrich',
    ['Eagle', 'Sparrow', 'Pigeon'],
    'Ostriches are flightless running birds.'
  ),
  q(
    'Space',
    'What galaxy contains our Solar System?',
    'Milky Way',
    ['Andromeda', 'Sombrero', 'Whirlpool'],
    'Our Solar System is in the Milky Way.'
  )
];

// Preserve the original rows and add only unique prompts.
export const triviaBank = [...new Map(
  [...originalTrivia, ...extraTrivia].map((question) => [question.prompt, question])
).values()];

export const riddleBank = riddles;

export const wordBank = [
  ['apple', 'A five-letter fruit that grows on trees.'],
  ['tiger', 'A striped big cat.'],
  ['ocean', 'A vast body of salt water.'],
  ['piano', 'A musical instrument with black and white keys.'],
  ['cloud', 'A visible collection of water droplets in the sky.'],
  ['light', 'What helps us see in the dark.'],
  ['bread', 'A baked food often made with flour.'],
  ['pearl', 'A lustrous gem formed in some mollusks.'],
  ['robot', 'A machine that can perform programmed tasks.'],
  ['flame', 'The bright part of a fire.'],
  ...riddles.filter(([answer]) => /^[a-z]+$/.test(answer))
];

export const truthPrompts = [
  'What hobby would you love to learn?',
  'What is your favorite game and why?',
  'What is an accomplishment you are proud of?',
  'What song always cheers you up?',
  'What is the funniest harmless thing that happened to you?',
  'What is your dream travel destination?'
];

export const darePrompts = [
  'Draw a tiny star and share it if you want.',
  'Give someone a sincere compliment.',
  'Write a three-word story.',
  'Invent a funny name for a fictional pet.',
  'Name three good things about today.',
  'Describe your day using only three emojis.'
];
