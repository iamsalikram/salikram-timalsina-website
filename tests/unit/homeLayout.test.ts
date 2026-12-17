import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_HOME_BLOCKS, DEFAULT_SITE_SETTINGS } from '../../src/shared/defaults';
import {
  SIDEBAR_TEMPLATE_LABELS,
  buildOrderedHomeRows,
  duplicateHomeBlock,
  moveBlockRelative,
  resolveSidebarTemplate,
} from '../../src/shared/homeLayout';

describe('Home Layout Block Engine & Dynamic Sidebars', () => {
  it('sorts top-level blocks strictly by order and groups paired row children', () => {
    const rows = buildOrderedHomeRows(DEFAULT_HOME_BLOCKS, true);
    assert.ok(rows.length >= 10);
    const paired1 = rows.find((r) => r.block.type === 'paired_row_1');
    assert.ok(paired1, 'paired_row_1 should exist');
    assert.equal(paired1.children.length, 2);
    for (let i = 1; i < rows.length; i += 1) {
      assert.ok(rows[i].block.order >= rows[i - 1].block.order);
    }
  });

  it('duplicates a native block cleanly without overwriting original id or converting to custom_section', () => {
    const updated = duplicateHomeBlock(DEFAULT_HOME_BLOCKS, 'blk-articles-feed', 'dup1');
    assert.equal(updated.length, DEFAULT_HOME_BLOCKS.length + 1);
    const dup = updated.find((b) => b.id === 'blk-articles_feed-dup1');
    assert.ok(dup, 'duplicated articles_feed block must preserve native type');
    assert.equal(dup.type, 'articles_feed');
    assert.equal(dup.locked, false);
  });

  it('duplicates paired_row blocks together with independent child blocks', () => {
    const updated = duplicateHomeBlock(DEFAULT_HOME_BLOCKS, 'blk-row-1', 'p2');
    assert.equal(updated.length, DEFAULT_HOME_BLOCKS.length + 3);
    const parentCopy = updated.find((b) => b.id === 'blk-paired_row_1-p2');
    assert.ok(parentCopy);
    const childCopies = updated.filter((b) => b.parentId === parentCopy.id);
    assert.equal(childCopies.length, 2);
  });

  it('moves unlocked sibling blocks up and down without crossing locked header/footer', () => {
    const moved = moveBlockRelative(DEFAULT_HOME_BLOCKS, 'blk-categories', 'up');
    const sorted = [...moved].filter((b) => !b.parentId).sort((a, b) => a.order - b.order);
    const catIdx = sorted.findIndex((b) => b.id === 'blk-categories');
    const adHeaderIdx = sorted.findIndex((b) => b.id === 'blk-ad-header');
    assert.ok(catIdx < adHeaderIdx, 'categories should move above ad_header');

    // Locked header cannot be moved
    const lockedAttempt = moveBlockRelative(DEFAULT_HOME_BLOCKS, 'blk-header', 'down');
    assert.deepEqual(
      lockedAttempt.map((b) => b.id),
      DEFAULT_HOME_BLOCKS.map((b) => b.id)
    );
  });

  it('resolves sidebar settings for all 15 public page templates', () => {
    assert.equal(SIDEBAR_TEMPLATE_LABELS.length, 15);
    for (const tpl of SIDEBAR_TEMPLATE_LABELS) {
      const resolved = resolveSidebarTemplate(DEFAULT_SITE_SETTINGS.sidebarConfig, tpl.key);
      assert.ok(resolved.placement === 'left' || resolved.placement === 'right');
      assert.ok(Array.isArray(resolved.widgets) && resolved.widgets.length > 0);
    }
  });
});
