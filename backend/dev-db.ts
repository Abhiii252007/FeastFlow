import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { endpoint, table } from './dev-local'

const cwd = '.dynamodb-local'
const jar = 'DynamoDBLocal.jar'
const url = 'https://d1ni2b6xgvw0s0.cloudfront.net/v2.x/dynamodb_local_latest.zip'

function install() {
  if (existsSync(join(cwd, jar))) return
  mkdirSync(cwd, {recursive:true})
  console.log('Downloading DynamoDB Local…')
  const curl = (src:string) => ['-fsSL', '--max-time', '150', src]
  const checksum = execFileSync('curl', curl(url+'.sha256'), {encoding:'utf8'})
  execFileSync('curl', [...curl(url),'-o','db.zip'], {cwd,stdio:'inherit'})
  const digest = createHash('sha256').update(readFileSync(join(cwd,'db.zip'))).digest('hex')
  if (!checksum.toLowerCase().includes(digest)) throw Error('DynamoDB Local checksum mismatch')
  execFileSync('tar', ['-xf','db.zip'], {cwd,stdio:'inherit'})
}

async function main() {
  install()
  const java = spawn('java', ['-Djava.library.path=./DynamoDBLocal_lib','-jar',jar,
    '-sharedDb','-inMemory','-port','8000','-disableTelemetry'], {cwd,stdio:'inherit',windowsHide:true})
  process.on('exit', () => java.kill())
  process.once('SIGINT',()=>process.exit(0))
  process.once('SIGTERM',()=>process.exit(0))
  java.on('exit',code=>process.exit(code ?? 1))
  for (let i=0; i<60; i++) {
    try {
      const response = await fetch(endpoint, {signal:AbortSignal.timeout(1000)})
      await response.body?.cancel()
      execFileSync('aws', ['dynamodb','create-table','--endpoint-url',endpoint,
        '--table-name',table,'--attribute-definitions','AttributeName=code,AttributeType=S',
        '--key-schema','AttributeName=code,KeyType=HASH','--billing-mode','PAY_PER_REQUEST',
        '--no-cli-pager'], {stdio:['ignore','ignore','inherit'],windowsHide:true})
      console.log('Gatherings ready at '+endpoint)
      return
    } catch (error) {
      if (!(error instanceof TypeError) || i===59) throw error
      await delay(500)
    }
  }
}
main().catch(error=>{console.error(error.message); process.exit(1)})
