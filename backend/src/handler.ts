import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { APIGatewayProxyEventV2 } from 'aws-lambda'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb'
import { applyAction, deriveBoard, RuleError, settings, type State } from './rules'
import type { ApiRoutes, ApiError } from '../../shared/contracts'

const db = DynamoDBDocumentClient.from(new DynamoDBClient(
  process.env.AWS_SAM_LOCAL ? { endpoint: 'http://host.docker.internal:8000' } : {}
))
const TableName = process.env.TABLE_NAME!
function venue(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.length > 80)
    throw new RuleError(400, 'Enter a venue of 1–80 characters.')
  return value.trim()
}
const hash = (token: string) => createHash('sha256').update(token).digest('hex')
const reply = (statusCode: number, data: ApiRoutes[keyof ApiRoutes]['response'] | ApiError['body']) => ({
  statusCode, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  body: JSON.stringify(data)
})

async function save(item: State, version?: number) {
  try {
    await db.send(new PutCommand({
      TableName, Item: item,
      ...(version === undefined ? {
        ConditionExpression: 'attribute_not_exists(#code)', ExpressionAttributeNames: { '#code': 'code' }
      } : {
        ConditionExpression: '#v = :expected',
        ExpressionAttributeNames: { '#v': 'version' }, ExpressionAttributeValues: { ':expected': version }
      })
    }))
    return true
  } catch (error) {
    if (error instanceof Error && error.name === 'ConditionalCheckFailedException') return false
    throw error
  }
}

async function load(code: string) {
  const result = await db.send(new GetCommand({ TableName, Key: { code }, ConsistentRead: true }))
  return result.Item as State | undefined
}

export const handler = (event: APIGatewayProxyEventV2) => handle(event, { load, save })

type Request = Pick<APIGatewayProxyEventV2, 'headers' | 'body' | 'pathParameters'> & {
  requestContext: { http: { method: string } }
}
export async function handle(event: Request, store: {load: typeof load; save: typeof save}) {
  let current: State | undefined
  try {
    const body = JSON.parse(event.body || '{}')
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new RuleError(400, 'Invalid body.')
    const code = event.pathParameters?.code
    const read = event.requestContext.http.method === 'GET'
    const token = randomBytes(32).toString('base64url')
    const id = randomUUID()
    if (!code) {
      if (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 120)
        throw new RuleError(400, 'Enter a host name.')
      const state: State = {
        code: randomBytes(16).toString('base64url'), version: 1,
        settings: { ...settings(body.settings), venue: venue(body.settings.venue) },
        members: [{ id, name: body.name.trim(), role: 'host', tokenHash: hash(token) }],
        backups: [], claims: []
      }
      for (let attempt = 1; attempt <= 3; attempt++) {
        if (attempt > 1) state.code = randomBytes(16).toString('base64url')
        if (await store.save(state))
          return reply(200, { code: state.code, token, memberId: id, board: deriveBoard(state) })
      }
      return reply(503, { message: 'Busy. Try again.' })
    }
    const auth = event.headers.authorization ?? event.headers.Authorization
    const digest = auth?.startsWith('Bearer ') ? hash(auth.slice(7)) : undefined
    const joining = body.type === 'join'
    let initialSettings: State['settings'] | undefined
    for (let attempt = 1; attempt <= 3; attempt++) {
      current = await store.load(code)
      if (!current) return reply(400, { message: 'Invalid invitation.' })
      if (read) return reply(200, { board: deriveBoard(current) })
      const actor = current.members.find(m => m.tokenHash === digest)
      if (!joining && !actor) return reply(401, { message: 'Join to continue.' })
      // Recheck ownership and capacity on every retry, even after unrelated updates.
      if (body.expectedVersion !== undefined) {
        if (!Number.isSafeInteger(body.expectedVersion) || body.expectedVersion < 1)
          throw new RuleError(400, 'Invalid version.')
        if (body.expectedVersion > current.version ||
            (body.expectedVersion !== current.version && body.type === 'updateSettings' &&
             JSON.stringify(initialSettings) !== JSON.stringify(current.settings)))
          throw new RuleError(409, 'Menu changed. Review before retrying.')
      }
      initialSettings ??= current.settings
      const next = applyAction(current, {
        ...body, memberId: joining ? id : actor!.id, tokenHash: hash(token)
      })
      if (body.type === 'updateSettings') next.settings.venue = venue(body.settings.venue)
      if (await store.save(next, current.version)) return reply(200, {
        board: deriveBoard(next), ...(joining ? { token, memberId: id } : {})
      })
      console.info('Version conflict', { attempt, version: current.version })
    }
    return reply(503, { message: 'Busy. Refresh before retrying.' })
  } catch (error) {
    if (error instanceof SyntaxError) return reply(400, { message: 'Invalid JSON.' })
    if (error instanceof RuleError) {
      if (error.status === 409) console.info('Refused change', error.message)
      return reply(error.status, { message: error.message,
        ...(error.status === 409 && current ? { board: deriveBoard(current) } : {}) })
    }
    console.error('Storage failure', error instanceof Error ? error.name : 'Unknown')
    return reply(503, { message: 'Busy. Refresh before retrying.' })
  }
}
