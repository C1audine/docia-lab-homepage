# DOCIA Legacy 内容迁移报告

- 状态：**passed**
- 开始：2026-12-04T15:33:56.571Z
- 结束：2026-12-04T15:33:59.546Z
- 源 HEAD：`908712ba629a852ef177e2dda6cdcf293dc2dbc1`
- 公开 revision：65

## 数量对账

```json
{
  "people": 12,
  "currentPeople": 6,
  "alumni": 6,
  "publications": 34,
  "researchAreas": 3,
  "news": 8,
  "honors": 2,
  "galleryPhotos": 0,
  "mediaFilesImported": 0,
  "recruitmentDrafts": 1
}
```

## 检查

```json
{
  "expected": {
    "people": 12,
    "publications": 34,
    "research": 3,
    "news": 8,
    "honors": 2,
    "gallery": 0
  },
  "actual": {
    "people": 12,
    "publications": 34,
    "research": 3,
    "news": 8,
    "honors": 2,
    "gallery": 0
  },
  "errors": []
}
```

## 关系

- `metadata.members` 仅导入为 relatedMembers，不自动成为作者位置关系。
- `stochastic` 第四作者（零基位置 3，J. Lu）是唯一人工确认的作者—成员关系。
- 论文与研究方向的关联先导入论文，再发布研究方向，最后通过新版本补上论文→方向关系。
- 当前仓库没有相册照片，因此 galleryPhotos=0；没有伪造记录。
- 招生源仍为草稿，只导入草稿，不公开。

## 错误

无
