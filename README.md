# NeighborhoodDeals

社区团购平台：团长开团、团员拼单。前端 React + Vite，后端 Express + SQLite，图片托管于阿里云 OSS。

## 功能概览

- 团员：浏览进行中的团购、搜索、加购物车、下单支付、查看订单与拼团结果
- 团长：新建/复制团购、管理商品、手动截团、按订单流转取货状态（待取货/已完成）
- 消息中心：订单状态变动与截团自动通知，团长与团员一对一沟通，WebSocket 实时推送
- 平台机制：截止时间自动截团结算、按商品粒度成团、未成团商品自动退款、15 分钟未支付订单自动取消、库存实时扣减

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | React 19、Vite 8、React Router 7、Axios |
| 后端 | Express 5、better-sqlite3、JWT、lru-cache、WebSocket（ws） |
| 图片 | 阿里云 OSS |

## 快速启动

环境要求：Node.js 20 及以上。

```bash
# 1. 安装依赖（根目录，npm workspaces 会同时安装前后端）
npm install

# 2. 配置环境变量：复制 server/.env.example 为 server/.env，按需修改
#    至少保证 JWT_SECRET 有值；图片上传功能需要补充 OSS 配置

# 3. 初始化数据库（清空并重建全部演示数据）
npm run seed -w server

# 4. 同时启动前后端
npm run dev
```

启动后访问：

- 前端：http://localhost:5173
- 后端接口：http://localhost:3000/api

单独启动某一端：

```bash
npm run dev:server   # 仅后端（nodemon，端口 3000）
npm run dev:client   # 仅前端（Vite，端口 5173）
```

生产构建（前端产物输出到 client/dist）：

```bash
npm run build
```

### 说明

- 数据库文件位于 `server/database/neighborhood_deals.db`（已被 .gitignore 忽略），首次启动自动建表
- 演示数据全部由 `server/database/seed.js` 生成，商品图和头像直接引用 OSS 上的资源，无需本地图片
- `npm run seed -w server` 可随时重复执行，会清空现有数据并重建
- 图片上传接口使用阿里云 OSS：AccessKey 从系统环境变量 `OSS_ACCESS_KEY_ID` / `OSS_ACCESS_KEY_SECRET` 读取，其余配置见 `server/.env`
- 每次运行需要创建新的.env文件，运行：`Copy-Item server/.env.example server/.env`，然后在.env文件中改变`JWT_SECRET`：`JWT_SECRET=your_own_random_secret_string`

## 演示账号

密码统一为 `123456`

### 团长

| 邮箱 | 姓名 |
| --- | --- |
| org@test.com | Olivia Grant |
| maria@test.com | Maria Lopez |
| david@test.com | David Chen |
| emma@test.com | Emma Wilson |
| kenji@test.com | Kenji Tanaka |
| priya@test.com | Priya Sharma |

### 团员

| 邮箱 | 姓名 |
| --- | --- |
| user@test.com | Sophie Lau（演示账号） |
| alice@test.com | Alice Chan |
| ben@test.com | Ben Ho |
| chloe@test.com | Chloe Lam |
| daniel@test.com | Daniel Wong |
| eva@test.com | Eva Ng |
| frank@test.com | Frank Liu |
| grace@test.com | Grace Cheung |
| henry@test.com | Henry Kwok |
| isabel@test.com | Isabel Reyes |
| jason@test.com | Jason Tse |
| karen@test.com | Karen Yip |
| leo@test.com | Leo Martins |
| mia@test.com | Mia Fernandez |
| nathan@test.com | Nathan Chiu |
| wendy@test.com | Wendy Tsang |

## 演示数据

- 6 个团长、16 个团员
- 10 个团购：7 个进行中、1 个手动截团、1 个成功结束、1 个流团退款
- 37 个商品、69 笔订单、若干购物车数据
- 订单覆盖待付款、已付款、待取货、已完成、已取消、部分退款、全额退款等全部状态

## Running unit tests

The backend unit tests use Node.js built-in `node:test` and a temporary SQLite database. They cover user, group, cart and order repository behavior, authentication/role middleware, image signature detection, and cache behavior.

From the repository root, install dependencies and run:

```bash
npm install
npm test --workspace=server
```

The test database is created under the operating system temporary directory and removed after the test run; your development database is not used.
