import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { stderr, stdin } from 'node:process';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { parseEnv } from 'node:util';

const envFilePath = '.env.local';
const projectKey = 'nightcorify';
const sonarQubeUrl = 'http://127.0.0.1:9000';

async function createProjectAnalysisToken(adminPassword) {
  const authorization = `Basic ${Buffer.from(`admin:${adminPassword}`).toString('base64')}`;
  async function requestSonarQube(endpoint, formFields) {
    const response = await fetch(`${sonarQubeUrl}/api/${endpoint}`, {
      headers: { Authorization: authorization },
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
      ...(formFields && { method: 'POST', body: new URLSearchParams(formFields) }),
    });
    if (!response.ok && (formFields || response.status !== 404)) {
      throw new Error(`SonarQube ${endpoint} returned HTTP ${response.status}.`);
    }
    return response;
  }

  const projectResponse = await requestSonarQube(`components/show?component=${projectKey}`);
  if (projectResponse.status === 404) {
    await requestSonarQube('projects/create', { project: projectKey, name: projectKey });
  }

  const tokenResponse = await requestSonarQube('user_tokens/generate', {
    name: `${projectKey}-local-${randomUUID()}`,
    type: 'PROJECT_ANALYSIS_TOKEN',
    projectKey,
  });
  const { token } = await tokenResponse.json();
  if (typeof token !== 'string' || !/^sqp_[a-f0-9]+$/.test(token)) {
    throw new Error('SonarQube did not return a project analysis token.');
  }
  return token;
}

async function promptForAdminPassword() {
  if (stdin.isTTY) stderr.write('Local SonarQube admin password: ');
  const passwordInput = createInterface({
    input: stdin,
    terminal: Boolean(stdin.isTTY),
    output: new Writable({ write: (_chunk, _encoding, done) => done() }),
  });
  try {
    for await (const password of passwordInput) {
      if (password) return password;
      break;
    }
    throw new Error('A SonarQube admin password is required.');
  } finally {
    passwordInput.close();
    if (stdin.isTTY) stderr.write('\n');
  }
}

async function setupSonarQube() {
  const envContents = existsSync(envFilePath) ? readFileSync(envFilePath, 'utf8') : '';
  if (parseEnv(envContents).SONAR_TOKEN) {
    console.log(`${envFilePath} already has SONAR_TOKEN. Remove that entry to generate a new token.`);
    return;
  }

  const analysisToken = await createProjectAnalysisToken(await promptForAdminPassword());
  const tokenEntry = `SONAR_TOKEN=${analysisToken}`;
  const tokenLine = /^[ \t]*(?:export[ \t]+)?SONAR_TOKEN[ \t]*=[^\r\n]*/gm;
  const separator = envContents && !envContents.endsWith('\n') ? '\n' : '';
  const updatedEnvContents = tokenLine.test(envContents)
    ? envContents.replace(tokenLine, tokenEntry)
    : `${envContents}${separator}${tokenEntry}\n`;
  const tempFilePath = `${envFilePath}.${randomUUID()}.tmp`;
  try {
    writeFileSync(tempFilePath, updatedEnvContents, { mode: 0o600, flag: 'wx' });
    renameSync(tempFilePath, envFilePath);
  } finally {
    rmSync(tempFilePath, { force: true });
  }
  console.log(`Saved the project analysis token to ${envFilePath}. Run bun run sonar to scan.`);
}

try {
  await setupSonarQube();
} catch (error) {
  console.error(error.cause?.code === 'ECONNREFUSED' ? `Start SonarQube at ${sonarQubeUrl} first.` : error.message);
  process.exitCode = 1;
}
