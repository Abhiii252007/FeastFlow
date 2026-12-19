import './dev-local'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import type { APIGatewayProxyEventV2 } from 'aws-lambda'
import { handler } from './src/handler'

export function apiServer(invoke = handler) {
  return createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1')
    const match = /^\/events(?:\/([\w-]+)(\/actions)?)?$/.exec(url.pathname)
    const code = match?.[1]
    const method = code && !match?.[2] ? 'GET' : 'POST'
    if (!match || req.method !== method) {
      res.writeHead(404, {'content-type':'application/json'}).end('{"message":"Unknown route"}')
      return
    }
    const routeKey = method + (code ? '/events/{code}' + (match[2] || '') : '/events')
    const headers = Object.fromEntries(Object.entries(req.headers)
      .map(([k,v])=>[k,Array.isArray(v) ? v.join(',') : v]))
    try {
      let body = ''
      req.setEncoding('utf8')
      for await (const part of req) {
        body += part
        if (body.length > 65536) {
          res.writeHead(400, {'content-type':'application/json'}).end('{"message":"Request too large"}')
          return
        }
      }
      const event: APIGatewayProxyEventV2 = {
        version:'2.0', routeKey, rawPath:url.pathname, rawQueryString:url.search.slice(1),
        headers, pathParameters:code ? {code} : undefined, body, isBase64Encoded:false,
        requestContext:{
          accountId:'local',apiId:'local',domainName:'localhost',domainPrefix:'local',
          requestId:randomUUID(),routeKey,stage:'$default',time:new Date().toISOString(),timeEpoch:Date.now(),
          http:{method,path:url.pathname,protocol:'HTTP/'+req.httpVersion,
            sourceIp:req.socket.remoteAddress || '',userAgent:req.headers['user-agent'] || ''}
        }
      }
      const result = await invoke(event)
      res.writeHead(result.statusCode,result.headers).end(result.body)
    } catch {
      res.writeHead(503, {'content-type':'application/json'}).end('{"message":"Local API unavailable"}')
    }
  })
}

if (require.main === module) {
  apiServer().listen(3000,'127.0.0.1',()=>console.log('FeastFlow API at http://127.0.0.1:3000'))
}
