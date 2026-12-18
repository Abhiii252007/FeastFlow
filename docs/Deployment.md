# FeastFlow deployment

Run these PowerShell commands yourself from the FeastFlow project root. Use Node.js 22.12+, npm, AWS SAM CLI and your own configured AWS profile. Never put credentials in source files. Deployment creates AWS resources and may incur charges.

## 1. Build and deploy the backend

Stop if any command fails. The npm build creates the Lambda bundle in `backend/dist` that SAM packages.

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run build
sam build --template-file template.yaml
sam deploy --guided
```

Choose a stack name such as `feastflow` and your region. Enable change review and allow SAM to create the Lambda role. The API is publicly reachable. The handler checks membership credentials for protected changes. Review the proposed resources before confirming. Copy the stack output named `ApiUrl`.

## 2. Publish the frontend

Paste the HTTPS API origin when prompted, without `/events`. The following commands restore the local development configuration after building the hosted bundle.

```powershell
$api = (Read-Host 'ApiUrl').Trim().TrimEnd('/')
if ($api -notmatch '^https://[^/\s]+$') { throw 'Expected the HTTPS API origin' }
$config = (Resolve-Path 'frontend/src/api.json').Path
$original = [IO.File]::ReadAllBytes($config)
try {
  [IO.File]::WriteAllText($config, (@{ origin = $api } | ConvertTo-Json))
  npm.cmd run build
  if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
} finally {
  [IO.File]::WriteAllBytes($config, $original)
}
$zip = Join-Path $env:TEMP ('feastflow-' + [guid]::NewGuid() + '.zip')
Compress-Archive -Path 'frontend/dist/*' -DestinationPath $zip
Write-Output $zip
```

In [Amplify Hosting](https://console.aws.amazon.com/amplify/), create an app and choose **Deploy without Git**. Enter an app name and branch name. Upload the printed ZIP from your computer with `index.html` at its root. Save and deploy. Open the resulting HTTPS site.

## 3. Smoke test

In the same PowerShell session, run the HTTP test against your API. It creates one test gathering.

```powershell
npx.cmd tsx backend/test/collision.ts $api
```

Expect one 200 and one 409 for the same dish, then two successful writes for different dishes. On the hosted site, create a separate gathering and open its invite in a private window. Join, claim a dish and confirm the host sees the update within a refresh cycle. Release it, verify the shortage returns and copy the gap message. Check the count and invite link without sending it.

References include the [SAM deployment guide](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/using-sam-cli-deploy.html) and [Amplify manual hosting guide](https://docs.aws.amazon.com/amplify/latest/userguide/manual-deploys.html).
