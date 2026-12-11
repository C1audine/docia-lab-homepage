import * as migration_20261204_135715_poc_initial from './20261204_135715_poc_initial';
import * as migration_20261204_143814_expand_content from './20261204_143814_expand_content';
import * as migration_20261212_020000_refresh_public_snapshot from './20261212_020000_refresh_public_snapshot';

export const migrations = [
  {
    up: migration_20261204_135715_poc_initial.up,
    down: migration_20261204_135715_poc_initial.down,
    name: '20261204_135715_poc_initial',
  },
  {
    up: migration_20261204_143814_expand_content.up,
    down: migration_20261204_143814_expand_content.down,
    name: '20261204_143814_expand_content'
  },
  {
    up: migration_20261212_020000_refresh_public_snapshot.up,
    down: migration_20261212_020000_refresh_public_snapshot.down,
    name: '20261212_020000_refresh_public_snapshot'
  },
];
