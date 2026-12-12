import { launch, url, envFile, secret } from './setup/runner.mjs'
launch({
  id: 'insights',
  clear: { ADMIN_PASSWORD: '' },
  marker: 'src/installation/expect-private-pack',
  ports: { web: 3000, db: 55440 },
  options: ['name', 'email', 'locale'],
  locales: ['en', 'es'],
  tools: ['pnpm'],
  compose: ['-f', 'compose.dev.yaml'],
  configure({ web, db }, { name = 'Sample Press', email = 'admin@localhost.test', locale = 'en' }) {
    const password = secret()
    envFile(
      '.env',
      {
        INSIGHTS_DB_PORT: db,
        INSIGHTS_DB_PASSWORD: password,
        DATABASE_URL: 'postgres://insights:' + password + '@127.0.0.1:' + db + '/insights',
        INSIGHTS_ORGANIZATION: name,
        INSIGHTS_UI_LOCALE: locale,
        APP_URL: url(web),
        AUTH_SECRET: secret(),
        ADMIN_EMAIL: email,
        ADMIN_PASSWORD: secret(),
        ADMIN_RESET: 'false',
        COLLECT_SCHEDULE: 'off',
      },
      '.env.example',
    )
  },
  install: (run) => run('Installing Insights', ['pnpm', 'install', '--frozen-lockfile']),
  prepare: ({ run }) => run('Migrating Insights', ['pnpm', 'db:migrate']),
  start: ({ run, ports }) =>
    run(
      'Starting Insights',
      ['pnpm', 'exec', 'next', 'dev', '-H', '127.0.0.1', '-p', String(ports.web)],
      { service: true },
    ),
  checks: ({ web }) => [
    ['Health', web, '/api/health', 'healthy'],
    ['Dashboard', web, '/login'],
    ['Sources sign-in', web, '/sources', 302, '/login'],
  ],
  next: 'Sign in using ADMIN_EMAIL and ADMIN_PASSWORD in your local .env. The empty dashboard is expected. Collection stays off.',
})
