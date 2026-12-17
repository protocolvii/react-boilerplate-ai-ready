# Redux 四文件模板

先按 [api-policy.json](../../../api-policy.json) 和[接口维护模式](../../contract-development.md#接口维护模式)确认业务域。Article、`/article` 和示例字段仅作说明。接入前核对实际方法、路径、参数、响应和错误协议。`managed` 域按 OpenAPI 同步维护业务规格、Mock 和测试，`external` 域沿用已有后端资料，不自行补协议或 Vite Mock。

## 选择模板

- [basic](basic/) 适用于同一列表槽一次只有一个有效请求，且清理后没有晚到响应风险的流程。
- [requestId](requestId/) 适用于同一列表槽可能并发（如快速搜索、连续翻页），或清理后必须忽略晚到响应的流程。它只保护列表槽，详情和关联数据另按[并发边界](../../redux-development.md#清理退出与并发边界)处理。

## 接入顺序

1. 先找已有领域并在原处扩展。新领域将所选模板的四文件复制到 `src/containers/<领域名>/`。按[文件分工与命名映射](../../redux-development.md#文件分工与命名映射)替换目录和函数中的 `Article`、注册键和状态节点 `article`、常量和前缀 `ARTICLE`。
2. 按操作同步裁剪四文件。`api.js` 组织请求，`actions.js` 定义类型和动作，`reducer.js` 维护初值、三阶段和清理，`selectors.js` 派生页面数据。移除未用操作的导入、状态和引用，保留完整分层。参数顺序和状态规则见[四文件模板](../../redux-development.md#四文件模板)。
3. 将[注册片段](integration/reducers.example.js)合并到 `src/reducers.js`，核对注册键与根 selector。
4. 参考[列表页](integration/index.js)接入搜索、分页、重试和删除。新增与编辑见[保存反馈](../../redux-development.md#保存关闭与成功反馈)和[详情回填](../../redux-development.md#详情和编辑回填)。按[工程接入顺序](../../redux-development.md#工程接入顺序)完成业务页面接入与验证。

两套模板共用 `integration/`。示例的相对导入复制到目标位置后才生效，列表页应与领域四文件同级（例如 `src/containers/Article/index.js`）。示例不注册到项目路由，示例接口不写入正式 OpenAPI、业务规格或 Mock。
