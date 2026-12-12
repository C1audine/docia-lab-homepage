-- 只输出表名、记录数和有序摘要，不把账号、密钥、草稿写入部署日志。
-- 不依赖物理行序或主键；Payload 的关联表、历史版本和审计记录也在检查范围内。
SET timezone = 'UTC';
SET datestyle = 'ISO, YMD';
SET extra_float_digits = 3;
SELECT format(
  'SELECT %L, count(*), md5(coalesce(string_agg(h, '''' ORDER BY h COLLATE "C"), ''''))
     FROM (SELECT md5(to_jsonb(t)::text) AS h FROM %I.%I AS t) AS hashes',
  schemaname || '.' || tablename, schemaname, tablename)
FROM pg_tables
WHERE schemaname NOT IN ('pg_catalog','information_schema') AND schemaname !~ '^pg_'
ORDER BY schemaname COLLATE "C", tablename COLLATE "C"
\gexec

-- 仅比较最大 ID 会漏掉删除过的记录和从未使用过的序列。
SELECT format('SELECT %L, last_value, is_called FROM %I.%I',
              schemaname || '.' || sequencename, schemaname, sequencename)
FROM pg_sequences WHERE schemaname !~ '^pg_'
ORDER BY schemaname COLLATE "C", sequencename COLLATE "C"
\gexec
