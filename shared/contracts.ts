export type Category = 'Starters' | 'Mains' | 'Desserts' | 'Drinks'
export type Settings = {
  title: string
  mealTime: string
  venue?: string // Older stored gatherings can lack a venue.
  headcount: number
  targets: Record<Category, number>
}
export type SettingsInput = Omit<Settings, 'targets'> & { venue: string; targets?: Partial<Settings['targets']> }
export type PublicMember = { id: string; name: string; role: 'host' | 'guest' }
export type Member = PublicMember & { tokenHash: string }
export type Claim = { dishId: string; memberId: string; servings: number }
export type Backup = { memberId: string; category: Category; remaining: number }
type Gathering = {
  code: string
  version: number
  settings: Settings
  claims: Claim[]
  backups: Backup[]
}
export type State = Gathering & { members: Member[]; expiresAt?: number }
export type Course = {
  category: Category
  total: number
  target: number
  shortage: number
  surplus: number
  suggestions: Backup[]
}
export type Board = Gathering & { members: PublicMember[]; courses: Course[]; covered: boolean }

export type CreateRequest = { name: string; settings: SettingsInput }
export type ActionRequest = (
  | { type: 'join'; name: string }
  | { type: 'updateSettings'; settings: SettingsInput }
  | { type: 'leave' | 'revokeBackup' }
  | { type: 'offerBackup'; category: Category; capacity: number }
  | { type: 'release'; dishId: string }
  | { type: 'claim' | 'acceptBackup'; dishId: string; servings: number }
) & { expectedVersion?: number }

// Only the handler adds authenticated identity and hashes to a client request.
export type Action = { memberId: string } & (
  | (Extract<ActionRequest, { type: 'join' }> & { tokenHash: string })
  | Exclude<ActionRequest, { type: 'join' }>
)

export type Session = { memberId: string; token: string }
export type BoardResponse = { board: Board }
export type JoinResponse = BoardResponse & Session
export type CreateResponse = JoinResponse & { code: string }
export type ActionResponse = BoardResponse | JoinResponse
export type ApiError =
  | { status: 400 | 401 | 403 | 503; body: { message: string } }
  | { status: 409; body: { message: string; board: Board } }
export type ApiRoutes = {
  'POST /events': { request: CreateRequest; response: CreateResponse }
  'GET /events/{code}': { code: string; request: undefined; response: BoardResponse }
  'POST /events/{code}/actions': { code: string; request: ActionRequest; response: ActionResponse }
}
