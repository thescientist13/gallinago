import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Runner } from 'gallinago';

const directory = fileURLToPath(new URL('.', import.meta.url));

describe('Default setup directory', function() {
  it('uses the calling file directory rather than the process working directory', async function() {
    const runner = new Runner();
    assert.notEqual(path.resolve(directory), process.cwd());
    await runner.setup();
    assert.equal(runner.rootDir, path.resolve(directory));

    const output = new URL('./message.txt', import.meta.url);
    try {
      await runner.runCommand(new URL('../../fixtures/cli-writes-file.ts', import.meta.url));
      assert.equal(fs.readFileSync(output, 'utf8'), 'hello');
    } finally {
      await runner.teardown([output]);
    }
    assert.ok(fs.existsSync(directory));
  });

  it('accepts options without a directory and cleans up setup files', async function() {
    const runner = new Runner();
    const destination = new URL('./copied.txt', import.meta.url);
    try {
      await runner.setup({
        create: false,
        setupFiles: [{ source: new URL(import.meta.url), destination }]
      });
      assert.equal(runner.rootDir, path.resolve(directory));
      assert.ok(fs.existsSync(destination));
    } finally {
      await runner.teardown();
    }
    assert.equal(fs.existsSync(destination), false);
    assert.ok(fs.existsSync(directory));
  });

  it('rejects callers without a filesystem path and restores an absent formatter', async function() {
    const descriptor = Object.getOwnPropertyDescriptor(Error, 'prepareStackTrace');
    try {
      Reflect.deleteProperty(Error, 'prepareStackTrace');
      const runner = new Runner();
      // Give the evaluated code a relative filename so setup() rejects it in Bun too.
      // Without this, Bun uses the spec file's absolute path and setup() succeeds.
      const setupFromEval = new Function('runner', 'return runner.setup();\n//# sourceURL=gallinago-evaluated.js');
      await assert.rejects(setupFromEval(runner), /pass an explicit rootDir/);
      assert.equal(Object.hasOwn(Error, 'prepareStackTrace'), false);
      assert.equal(runner.rootDir, undefined);
    } finally {
      if (descriptor) Object.defineProperty(Error, 'prepareStackTrace', descriptor);
    }
  });

  it('preserves custom stack formatting and a disabled stack trace limit', async function() {
    const descriptor = Object.getOwnPropertyDescriptor(Error, 'prepareStackTrace');
    const limit = Error.stackTraceLimit;
    const formatter = () => 'custom stack';
    try {
      Error.prepareStackTrace = formatter;
      Error.stackTraceLimit = 0;
      const runner = new Runner();
      await runner.setup();
      assert.equal(runner.rootDir, path.resolve(directory));
      assert.equal(Error.prepareStackTrace, formatter);
      assert.equal(Error.stackTraceLimit, 0);
    } finally {
      Error.stackTraceLimit = limit;
      if (descriptor) Object.defineProperty(Error, 'prepareStackTrace', descriptor);
      else Reflect.deleteProperty(Error, 'prepareStackTrace');
    }
  });
});
