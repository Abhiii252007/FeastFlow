import type { Action, Board, Category, Settings, SettingsInput, State } from '../../../shared/contracts'
export type { Action, Board, Category, Member, Settings, State } from '../../../shared/contracts'

export const categories = ['Starters', 'Mains', 'Desserts', 'Drinks'] as const satisfies readonly Category[]
const menu = {
  Starters: ['Gobhi pakora', 'Palak pakora', 'Hara bhara kebab', 'Corn soup'],
  Mains: ['Veg biryani', 'Pulao', 'Sarson ka saag with makki roti', 'Undhiyu', 'Dal makhani', 'Rajma chawal'],
  Desserts: ['Gajar halwa', 'Ras malai', 'Moong dal halwa', 'Kheer'],
  Drinks: ['Masala chai', 'Hot chocolate', 'Kesar haldi doodh', 'khawa']
}
export const dishes = categories.flatMap(category => menu[category].map(name => ({
  category, name, id: category.slice(0,-1).toLowerCase() + '-' + name.toLowerCase().replaceAll(' ', '-')
})))

export class RuleError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}
function fail(message: string, status = 400): never { throw new RuleError(status, message) }
function count(n: number, min = 1) {
  if (!Number.isSafeInteger(n) || n < min) fail('Invalid whole number of people or servings.')
  return n
}
function label(value: string) {
  if (typeof value !== 'string' || !value.trim() || value.length > 120) fail('Enter 1–120 characters.')
  return value.trim()
}
export function settings(input: SettingsInput): Settings {
  if (!input || typeof input.mealTime !== 'string' || !Number.isFinite(Date.parse(input.mealTime)))
    fail('Enter a meal time.')
  const headcount = count(input.headcount)
  if (headcount > 20) fail('Gatherings are limited to 20 people.')
  if (input.targets !== undefined && (!input.targets || typeof input.targets !== 'object' ||
      Array.isArray(input.targets) || Object.keys(input.targets).some(key => !categories.some(c => c === key))))
    fail('Choose serving targets for the listed courses.')
  const targets = {} as Settings['targets']
  for (const c of categories) {
    const target = input.targets?.[c]
    targets[c] = target === undefined ? headcount : count(target, 0)
  }
  return { title: label(input.title), mealTime: input.mealTime, headcount, targets }
}

// memberId and join tokenHash are supplied by the server, never trusted from JSON.
export function applyAction(state: State, a: Action): State {
  const id = a.memberId
  const actor = state.members.find(m => m.id === id)
  const next = structuredClone(state)
  next.version++
  if (a.type === 'join') {
    if (actor || state.members.length >= 20) fail('Cannot join this gathering.')
    next.members.push({ id, role: 'guest', name: label(a.name), tokenHash: a.tokenHash })
    return next
  }
  if (!actor) return fail('Join to continue.', 401)
  const other = (entry: {memberId:string}) => entry.memberId !== id
  switch (a.type) {
    case 'updateSettings':
      if (actor.role !== 'host') fail('Only the host can change settings.', 403)
      next.settings = settings(a.settings)
      break
    case 'leave':
      if (actor.role === 'host') fail('The host cannot leave.', 403)
      next.members = next.members.filter(m => m.id !== id)
      next.backups = next.backups.filter(other)
      next.claims = next.claims.filter(other)
      break
    case 'offerBackup':
      if (!categories.includes(a.category)) fail('Choose a valid category.')
      next.backups = next.backups.filter(other)
      next.backups.push({ memberId: id, category: a.category, remaining: count(a.capacity) })
      break
    case 'revokeBackup':
      next.backups = next.backups.filter(other)
      break
    case 'release': {
      if (!dishes.some(d => d.id === a.dishId)) fail('Unknown dish.')
      const claim = next.claims.find(c => c.dishId === a.dishId)
      if (!claim) fail('Already released.', 409)
      if (claim.memberId !== id) fail('Only the owner can release this dish.', 403)
      next.claims = next.claims.filter(c => c.dishId !== a.dishId)
      break
    }
    case 'claim':
    case 'acceptBackup': {
      const dish = dishes.find(d => d.id === a.dishId)
      if (!dish) return fail('Unknown dish.')
      const claim = next.claims.find(c => c.dishId === dish.id)
      if (claim && (a.type === 'claim' || claim.memberId !== id))
        fail('Dish already taken. Choose another dish.', 409)
      const servings = count(a.servings)
      if (a.type === 'acceptBackup') {
        const offer = next.backups.find(b => b.memberId === id)
        if (!offer || offer.category !== dish.category || servings > offer.remaining)
          return fail('Choose a dish and quantity within your offer.')
        if (!deriveBoard(state).courses.some(c => c.category === dish.category && c.shortage > 0))
          fail('This gap is already covered. Refresh the menu.', 409)
        offer.remaining -= servings
        if (!offer.remaining) next.backups = next.backups.filter(other)
      }
      if (claim) claim.servings = count(claim.servings + servings)
      else next.claims.push({ memberId: id, dishId: dish.id, servings })
      break
    }
    default: fail('Unknown action.')
  }
  return next
}

export function deriveBoard(s: State): Board {
  const courses = categories.map(category => {
    const target = s.settings.targets[category]
    const total = s.claims.reduce((sum,c) =>
      sum + (dishes.some(d => d.id === c.dishId && d.category === category) ? c.servings : 0), 0)
    const shortage = Math.max(0, target - total)
    const suggestions = s.backups.filter(b => shortage && b.category === category && b.remaining > 0)
      .sort((a,b) => b.remaining - a.remaining)
    return { category, total, target, shortage, surplus: Math.max(0, total-target), suggestions }
  })
  return {
    code: s.code, version: s.version, settings: s.settings, claims: s.claims, backups: s.backups,
    members: s.members.map(({id, name, role}) => ({id, name, role})),
    courses, covered: courses.every(c => !c.shortage)
  }
}
export function gapMessage(c: Board['courses'][number], invite: string) {
  return c.category + ' are ' + c.shortage + ' servings short (' + c.total + ' of ' + c.target +
    '). Can anyone cover? ' + invite
}
