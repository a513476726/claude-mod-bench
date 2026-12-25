# 提示音 · 测试

对应功能文档：[features/sounds](../../features/sounds/README.md)

共同文件：`hooks/sounds.test.tsx`（5 条）、`hooks/interaction.test.tsx`（2 条）

## 怎么跑

```bash
claude plugin test .                                        # 全部
claude plugin test . 2>&1 | grep -i "sounds page"           # 只看开关页
claude plugin test . 2>&1 | grep -i "picker"                # 只看音效下拉
```

## 覆盖的测试

| 测试 | 文件 | 验的是什么 |
|---|---|---|
| the catalogue has 24 clips: six families of four, every id unique | `hooks/sounds.test.tsx` | 目录正好 24 个、6 类各 4 个、id 唯一；`soundsByFamily()` 按分类顺序分组并覆盖全部 24 个 |
| every default pick is a catalogue clip, one per event | `hooks/sounds.test.tsx` | 三类事件齐全；每个默认音效 id 都在目录里 |
| an unknown or missing pick falls back to the event default | `hooks/sounds.test.tsx` | 已有选择照用；未知 id / 缺失 `picks` 回退到默认 |
| a fresh set has its own picks, and clips live under sounds/<id>.wav | `hooks/sounds.test.tsx` | `freshSounds()` 的 `picks` 不共享引用；`assetOf` 映射到 `sounds/<id>.wav`；中英文名称与未知 name 回退 |
| play honours both switches, preview ignores only the event switch, and the pick chooses the clip | `hooks/sounds.test.tsx` | 总开关 + 单事件开关门控；试听忽略事件自身开关但受总开关门控；播放路径取所选 id；未知 id 回退默认 |
| the sounds page holds four switches, a press flips one once, and each previews | `hooks/interaction.test.tsx` | 没有 `tab-pet`、没有顶层提示音页签；按「更多 → 提示音」出现 `sound-isOn/decision/done/error` 四行与 `preview-done`；行首是 `开` / `关` 标签、没有 emoji；按一次「任务完成」只翻一次（开 → 关），再按一次回到开 |
| each event row opens an inline picker of the 24 clips; picking one stores it and previews it | `hooks/interaction.test.tsx` | 三个事件行都有 `pick-*`（总开关行没有）；`pick-done` 初始显示「经典铃音」；按下前列表收起，按下后 `sound-opt:done:chime-drop` 等选项出现；点选项后列表收起、行尾变成「玻璃珠」、`audio.play` 收到 `sounds/chime-drop.wav`；再开再关后选择仍在 |

## 未自动化的部分

- 真实发声：只能在真机听（`afplay`）。
- 24 个 WAV 的听感与内容：生成器是确定性的，但测试不读音频字节、也不检查 `sounds/` 文件是否齐全（由手册与 `scripts/gen_sounds.py` 保证）。
- 事件触发时是否真的走 `notify`：事件桩里没有可靠的播放计数，靠手工会话验。
- 窄屏（<56 列 `▾` 只显示符号、<40 列试听收成 `▶`）时的对齐。
- 下拉展开后页面滚动到列表末尾的表现。

## 手工验证步骤

见 [features/sounds](../../features/sounds/README.md) 末尾「手工验证」。
