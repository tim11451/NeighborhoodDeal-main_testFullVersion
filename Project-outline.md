# NeighborhoodDeals：项目大纲

## 1. 项目目标

开发一个社区团购网站，让用户浏览并购买正在进行的团购商品；团长可以创建团购、管理商品，并查看订单。项目重点是完成一个可操作的前后端 Web 应用，而非实现生产环境的高并发或分布式系统。

## 2. 技术栈

- 前端：React
- 前端界面语言：English
- 后端：Node.js + Express
- 数据库：SQLite
- 接口形式：REST API，数据使用 JSON 传输
- 登录认证：JWT
- 缓存：lru-cache（进程内旁路缓存）
- 图片存储：阿里云 OSS（服务端直传，返回公网 URL）

## 3. 用户角色

| 角色 | 主要功能 |
| --- | --- |
| 团员（Consumer） | 注册、登录、浏览团购、加入购物车、下单、模拟支付、查看自己的订单 |
| 团长（Organizer） | 注册、登录、创建和管理自己的团购与商品、查看自己团购下的订单 |

## 4. 核心功能

### 4.1 账户

- 用户可选择“团员”或“团长”身份注册。
- 用户可使用账号和密码登录、退出，并查看或修改基本资料。
- 团长页面仅对团长开放。

### 4.2 团购与商品浏览

- 首页展示状态为“进行中”的团购。
- 每张团购卡片以商品列表样式展示该团销量最高的 3 个在售商品（已售罄的商品不展示），并显示取货地址与截止时间。
- 首页支持按团购编号、标题、团长名或商品名搜索进行中的团购。
- 用户可按类别浏览团购，点击进入团购详情。
- 团购详情显示该团购的取货地址、截止时间，以及商品名称、图片、规格、描述、价格、剩余/总库存和成团目标。
- 点击商品可进入独立的商品详情页，展示商品图片、规格、描述、价格、剩余/总库存、所属团购、取货地址、截止时间与成团结果，并可加入购物车。

### 4.3 团长管理

- 团长可以创建、编辑、手动关闭或重新开放自己的团购，设置取货地址与截止时间。
- 超过截止时间的团购由服务端自动结束并结算结果。
- 一个团购可包含多个商品，商品支持规格、描述与图片。
- 商品图片在前端居中裁切后上传，服务端校验 JPG/PNG 与 5MB 大小限制，存储在阿里云 OSS。
- 团长可新增、编辑或移除自己团购中的商品；已结束的团购不可再修改。
- 新建团购页面可以直接添加商品，商品随团购创建一并保存。
- 手动关闭（`CLOSED`）的团购暂停接单，不再显示给普通用户，但在截止时间前可以重新开放。
- 到达截止时间后，进行中或手动关闭的团购都会自动结束（`ENDED`）并结算结果；结束的团购为最终状态，不能重新开放，但可以复制进入新建团购页面。

### 4.4 购物车、下单与支付

- 团员可把商品加入购物车并调整数量。
- 提交订单时，系统检查商品仍在进行中且剩余库存足够，然后创建订单；剩余库存 = 总库存 − 未取消订单数量。
- 购物车里的商品来自多个团购时，一次提交会为每个团购各建一笔订单，且全部在同一事务内完成；任一团购校验失败则一笔订单也不创建，购物车保持不变。
- 下单后跳转到支付页，可逐笔完成模拟支付。
- 订单金额为所有订单项的价格乘数量之和。
- 使用“模拟支付”按钮将待支付订单改为已支付；不接入真实第三方支付。
- 团购关闭后不再接受支付；未支付的订单仍按超时规则自动取消。
- 团员可在支付页、我的订单页或订单详情页取消待支付订单，取消后占用的库存随即释放。
- 待支付订单创建后超过 15 分钟未支付，会被服务端自动取消，占用的库存随即释放。
- 团员只能查看自己的订单，团长只能查看自己团购下的订单。
- 团员可在订单列表点击进入独立的订单详情页，查看商品明细、取货地址与截止时间，并完成模拟支付。
- 团长可将已支付订单标记为待取货（READY）、完成（COMPLETED）或取消；取消订单会释放其占用的库存。

### 4.5 成团结果

- 每个商品设置总库存和最低成团数量。
- 团购到达截止时间自动结束时，系统比较每个商品的已支付数量和最低成团数量。
- 达到目标的商品标记为“成团”，未达到目标的商品标记为“未成团”。
- 至少一个商品成团时，团购整体结果标记为“成团”。
- 团员可在“我的订单”中查看所属团购的成团结果。
- 团购结束时，未成团商品对应的订单行金额自动退回（模拟退款，不回补库存）。
- 一单中只有部分商品未成团时，订单保持原状态并记录退款金额；全部商品都未成团时，订单标记为“已退款”。

### 4.6 消息与通知

- 订单创建、支付、待取货、完成、取消（含超时自动取消）以及团购截团结算时，系统自动向相关团员与团长发送站内消息。
- 截团时，每位有未取消订单的团员会收到成团/流团与退款结果通知，团长会收到整体结算通知。
- 团员与团长之间可一对一沟通：团员可从团购详情或订单详情发起会话，团长可从订单详情联系买家。
- 消息分为会话消息（`CHAT`）与订单通知（`ORDER`），消息中心按会话列表与订单动态两个标签展示。
- 在线用户通过 WebSocket（`/ws?token=`）实时收到新消息与最新未读数。

## 5. 简化业务规则

- 商品总库存不能小于 0，且不能低于已下单的数量。
- 用户不能购买非进行中团购中的商品。
- 用户只能管理自己的购物车和订单；团长只能管理自己的团购。
- 团购状态：`OPEN`（进行中）、`CLOSED`（已手动关闭，可重新开放）、`ENDED`（已截止结束，终态）。
- 团购结果状态：`PENDING`（待判断）、`SUCCESS`（成团）、`FAILED`（未成团）。
- 订单状态：`PENDING_PAYMENT`（待支付）、`PAID`（已支付）、`READY`（待取货）、`COMPLETED`（已完成）、`CANCELLED`（已取消）、`REFUNDED`（已退款）。
- 商品成团状态：`PENDING`（待判断）、`SUCCESS`（成团）、`FAILED`（未成团）。
- 会话只能在角色不同的两个用户之间建立（团长 ↔ 团员）；一条消息只能有一个发送方，系统通知的发送方为空。
- 数据表之间不设数据库外键，采用逻辑外键，关联校验与级联清理由服务层负责。

## 6. 主要数据表

| 表 | 关键字段 | 用途 |
| --- | --- | --- |
| `users` | id, name, email, password, role, phone, avatar, address, status | 用户账号与角色 |
| `categories` | id, name | 团购分类选项 |
| `groups` | id, organizer_id, title, category, pickup_address, deadline, status, result_status | 团购活动 |
| `group_items` | id, group_id, name, specification, description, price, total_stock, min_quantity, result_status | 团购中的商品（`total_stock` 为总库存，剩余库存由未取消订单推导） |
| `cart_items` | id, user_id, group_item_id, quantity | 购物车条目 |
| `orders` | id, user_id, group_id, total_amount, refund_amount, status | 订单主信息 |
| `order_items` | id, order_id, group_item_id, quantity, price, name, specification, image_url, refunded | 订单商品明细（下单时的快照） |
| `messages` | id, sender_id, recipient_id, type, order_id, group_id, title, content, is_read | 站内消息：订单通知（`sender_id` 为空）与团长/团员会话 |

## 7. 主要接口示例

| 功能 | 方法与路径 |
| --- | --- |
| 注册、登录 | `POST /api/auth/register`、`POST /api/auth/login` |
| 修改个人资料 | `PUT /api/auth/me` |
| 浏览团购 | `GET /api/groups`、`GET /api/groups/:id`、`GET /api/groups/categories` |
| 浏览团购商品 | `GET /api/groups/:id/items`、`GET /api/groups/items/:id` |
| 购物车 | `GET /api/cart`、`POST /api/cart/items`、`PUT /api/cart/items/:id`、`DELETE /api/cart/items/:id` |
| 创建订单、模拟支付与取消 | `POST /api/orders`、`POST /api/orders/:id/pay`、`POST /api/orders/:id/cancel` |
| 我的订单 | `GET /api/orders`、`GET /api/orders/:id` |
| 团长管理团购 | `GET/POST /api/organizer/groups`、`PUT /api/organizer/groups/:id` |
| 团长管理商品 | `POST /api/organizer/groups/:id/items`、`PUT /api/organizer/items/:id`、`DELETE /api/organizer/items/:id` |
| 团长处理订单 | `GET /api/organizer/orders`、`GET /api/organizer/orders/:id`、`PUT /api/organizer/orders/:id/status` |
| 消息中心 | `GET /api/messages/summary`、`GET /api/messages/conversations`、`GET /api/messages/thread/:peerId`、`POST /api/messages`、`POST /api/messages/thread/:peerId/read`、`GET /api/messages/notifications`、`POST /api/messages/notifications/read` |
| 实时推送 | `WS /ws?token=JWT`（新消息与未读数） |
| 商品图片上传 | `POST /api/uploads/images`（multipart/form-data，JPG/PNG，≤5MB） |

## 8. 页面清单

- 首页：团购列表和类别筛选
- 团购详情页：商品列表与加入购物车
- 商品详情页：商品信息与加入购物车
- 登录与注册页
- 个人资料页：修改昵称、手机号、取货地址与头像
- 购物车与确认订单页
- 支付页：下单后完成模拟支付或取消订单
- 我的订单页：订单列表，可进入订单详情页
- 订单详情页（团员）：商品明细、取货地址、模拟支付与取消订单
- 消息中心：会话列表、聊天线程、订单动态与未读角标（WebSocket 实时更新）
- 团长后台：团购管理（含商品图片上传）、商品管理、订单列表与订单详情页（状态流转）

## 9. 开发顺序

1. 建立 React、Express 和 SQLite 项目，完成数据库连接。
2. 完成注册、登录与角色权限。
3. 完成团长创建团购和商品的功能。
4. 完成首页、团购详情和商品浏览。
5. 完成购物车、订单创建和模拟支付。
6. 完成关闭团购和显示成团结果。
7. 测试主要用户流程并完善界面。