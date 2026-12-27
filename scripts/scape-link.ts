import { chromium } from 'playwright-core'
import { parseArgs } from './args.ts'
import { SOFTWARE_FLAGS, findChromium, serve } from './browser.ts'


/**
 * Do the scape's programs compile? The first shader error with its source, or
 * a clean pass, in about fifteen seconds.
 *
 * A program that fails to link throws nothing: the overlay card says so, the
 * page is never ready, and the studio waits its whole budget out before it
 * reports a timeout with no line in it. This opens the page small, hooks
 * `compileShader`, and leaves on the first answer.
 *
 *     bun run scape:link [--tier desktop] [--budget 60]
 */
const USAGE = 'bun run scape:link [--tier mobile|desktop|ultra|minimal] [--budget seconds]'

const PORT = 4176

/** Frames drawn before the page counts as linked: every program of the first view is compiled by then. */
const SETTLED = 3

/** Runs in the page before anything else: log the first failing line of any shader. */
function hookCompiler (): void {
  const proto   = WebGL2RenderingContext.prototype
  const compile = proto.compileShader

  proto.compileShader = function (shader: WebGLShader): void {
    compile.call(this, shader)

    if (this.getShaderParameter(shader, this.COMPILE_STATUS))
      return

    const log   = this.getShaderInfoLog(shader) ?? ''
    const lines = (this.getShaderSource(shader) ?? '').split('\n')
    const at    = Number((/0:(\d+)/).exec(log)?.[1] ?? 1)

    console.error(`[link] ${log}${lines.slice(Math.max(0, at - 4), at + 1).join('\n')}`)
  }
}

async function main (): Promise<number> {
  const args = parseArgs(Bun.argv.slice(2))

  if (args.has('help')) {
    console.log(USAGE)
    return 0
  }

  const tier             = args.str('tier', 'mobile')
  const server           = await serve(PORT)
  const browser          = await chromium.launch({ executablePath: findChromium(), args: SOFTWARE_FLAGS })
  const started          = performance.now()
  const deadline         = started + args.num('budget', 60) * 1000
  const errors: string[] = []

  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 200 }})

    page.on('console', message => {
      if (message.text().startsWith('[link]'))
        errors.push(message.text())
    })
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(hookCompiler)
    await page.goto(`http://127.0.0.1:${PORT}/?bridge&tier=${tier}`)

    let drawn = 0

    while (errors.length === 0 && drawn < SETTLED && performance.now() < deadline) {
      await Bun.sleep(500)
      drawn = Number(await page.evaluate('window.scape?.drawn?.() ?? 0').catch(() => 0))
    }

    const seconds = ((performance.now() - started) / 1000).toFixed(1)

    if (errors.length === 0 && drawn >= SETTLED) {
      console.log(`linked  ${tier}  ${seconds}s`)
      return 0
    }

    console.error(errors[0] ?? `no frame in ${seconds}s, and no shader error either`)
    return 1
  }
  finally {
    await browser.close()
    server.stop()
  }
}

if (import.meta.main)
  process.exit(await main())
