import { readFileSync } from 'node:fs';
import type { Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import { DIARY } from '../../client/testing/diary.ts';

/** Prints what the game was doing when a browser test failed. CI keeps nothing else to look at. */
export default class WhatHappened implements Reporter {
  onTestEnd(ended: TestCase, result: TestResult) {
    if (result.status === 'passed' || result.status === 'skipped') return;
    for (const { name, path } of result.attachments) {
      if (name !== DIARY || !path) continue;
      console.log(`What happened in "${ended.title}":\n${readFileSync(path, 'utf8')}`);
    }
  }
}
