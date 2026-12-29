// Secular/Cultural also includes memorials and awareness campaigns. Opt in by topic.
const themes = [
  // Odd traditions and playful challenges first.
  `talk like|rubber ducky|umbrella indoors|weird|silly|puddles?|tongue twister|spilled milk|different colored shoes|
   pajamas|plunger|pirate|own holiday|bad pun|jokes?|scales|compliment your mirror|no news|cherry pit spitting|
   do nothing|lost sock|answering message|napping|backwards?|be late|be a dork|dress up|whiner|fun at work|
   high five|sound check|adjust your chair|chocolate covered anything|leave the office early|sleeping|
   name yourself|nothing day|no socks|something on a stick|foolery`,
  `star wars|geek|towel|emoji|hobbit|wookiee|programmers?|pi day|video games?|board games?|puzzle|dice|yo-yo|
   solitaire|comics?|crossword|chess|lego|origami|paper airplane|ukulele|trick shot|beard|mustache|snowmobile|
   movie marathon|kazoo|karaoke|scarecrow|bubble wrap|socks?|bow tie|confetti|handwriting|juggling|sandcastle`,
  `penguins?|otter|hedgehog|squirrel|sloth|panda|llama|alpaca|cheetah|pug|corgi|cats?|dogs?|kittens?|puppies|
   puppy|golden retriever|hamster|unicorn|dinosaur|dolphin|giraffe|koala|wombat|parrot|flamingo|leopard|
   turtle|octopus|albatross|chickens|ferret`,
  `pizza|coffee|chocolate|popcorn|ice cream|cookies?|doughnuts?|donuts?|pancakes?|waffles?|cheese|cupcake|cake|
   candy|tacos?|burger|hamburger|bacon|fries|potato|pickles?|brownie|marshmallow|gingerbread|croissant|pretzel|
   cereal|gummy|jelly beans?|bubble tea|latte|sushi|noodles?|nachos|macaroni|lemonade|muffin|bagel|peanut butter|
   hot dog|sandwich|pie|pepper pot|bicarbonate of soda`
].map(words => new RegExp(`\\b(${words.replace(/\n\s*/g, '')})\\b`, 'i'))
const serious = /\b(awareness|prevention|remembrance|memorial|health|disease|rescue|abuse|rights|victims?|homeless|disaster|against|cancer|safety|therapy|adopt|conservation|death|war|veterans?|pro-life)\b/i
const source = 'https://raw.githubusercontent.com/james-see/everydayisaholiday/main/docs/holidays.json'
const cacheKey = 'worklog:fun-days:1'

export function funDays(rows) {
  const days = {}
  for (const row of rows) {
    if (!['Secular/Cultural', 'UN/International', 'Other'].includes(row?.category) ||
      typeof row.name !== 'string' || row.name.length > 90 ||
      typeof row.date !== 'string' || !/^\d\d-\d\d$/.test(row.date) || serious.test(row.name)) continue
    const topic = themes.findIndex(pattern => pattern.test(row.name))
    if (topic < 0) continue
    const name = row.name.replace(/ \(international.*\)$/i, '').replace(/ \/ May the Fourth$/, '')
    // Keep playful challenges first; prefer international over local picks within each tier.
    const international = /^(International|World) /.test(name)
    const score = topic === 0 ? (international ? 0 : 1) : topic + (international ? 1 : 5)
    const list = days[row.date] ??= []
    if (!list.some(item => item.name === name)) list.push({ name, score })
  }
  for (const date in days) {
    days[date] = days[date].sort((a, b) => a.score - b.score).map(item => item.name)
  }
  return days
}

export async function loadFunDays(signal) {
  let saved
  try {
    saved = JSON.parse(localStorage.getItem(cacheKey))
    if (saved && Date.now() - saved.time < 7 * 86400000) return saved.days
  } catch { /* Local storage may be disabled. */ }
  try {
    const response = await fetch(source, {
      credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)])
    })
    if (!response.ok) return saved?.days
    const days = funDays(await response.json())
    if (!Object.keys(days).length) return saved?.days
    try { localStorage.setItem(cacheKey, JSON.stringify({ time: Date.now(), days })) } catch { /* Use in memory. */ }
    return days
  } catch { return saved?.days }
}
