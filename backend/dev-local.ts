export const endpoint = 'http://127.0.0.1:8000'
export const table = 'Gatherings'

// Only change this dev process. Never fall back to a signed-in account.
for (const key of Object.keys(process.env)) if (key.startsWith('AWS_')) delete process.env[key]
const empty = process.platform === 'win32' ? 'NUL' : '/dev/null'
Object.assign(process.env, {
  AWS_CONFIG_FILE: empty, AWS_SHARED_CREDENTIALS_FILE: empty,
  AWS_ACCESS_KEY_ID: 'local', AWS_SECRET_ACCESS_KEY: 'local',
  AWS_REGION: 'ap-south-1', AWS_EC2_METADATA_DISABLED: 'true',
  AWS_ENDPOINT_URL_DYNAMODB: endpoint, TABLE_NAME: table,
  NO_PROXY: '127.0.0.1,localhost'
})
