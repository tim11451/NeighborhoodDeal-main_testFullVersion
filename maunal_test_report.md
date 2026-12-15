# NeighborhoodDeal — Manual Testing Report

## 1. Testing Information

| Item | Details |
|---|---|
| Project | NeighborhoodDeal |
| Testing Type | Manual Testing |
| Testing Environment | Local Development Environment |
| Browser | Google Chrome |
| Test Accounts | Demo Consumer and Organizer Accounts |
| Testers | Team Member 1 and Team Member 2 |
| Date | To be filled |

## 2. Testing Objectives

The purpose of manual testing is to verify that the main features of NeighborhoodDeal work correctly from the user's perspective.

The testing focuses on:
- User authentication and role-based access.
- Consumer shopping and ordering workflows.
- Organizer group-buying and product management.
- Order status management.
- Messaging and notifications.
- User profile and responsive interface.

## 3. Test Cases and Results

### 3.1 Authentication

| Test ID | Test Scenario | Expected Result | Actual Result | Status | Evidence |
|---|---|---|---|---|---|
| MT01 | Consumer login | Consumer can log in successfully. | Logged in successfully | Passed | ![alt text](manual_testing/mt01-consumerLogin.png) |
| MT02 | Organizer login | Organizer can log in successfully. | Logged in successfully | Passed | ![alt text](manual_testing/mt02-orgnizerLogin.png) |
| MT03 | Invalid login | An error message is displayed and login is rejected. | Error msg displayed and rejected | Passed | ![alt text](manual_testing/mt03-errorLogin.png) |

### 3.2 Consumer Features

| Test ID | Test Scenario | Expected Result | Actual Result | Status | Evidence |
|---|---|---|---|---|---|
| MT04 | Browse group buys | Available group buys are displayed. | Displayed Successfully | Passed | ![alt text](manual_testing/mt04-browseGroupBuys.png) |
| MT05 | Search and filter | Relevant results are displayed. | Filter Successfully | Passed | ![alt text](manual_testing/mt05-filter.png) |
| MT06 | View group and product details | Correct product and group information is displayed. | Displayed Successfully | Passed | ![alt text](manual_testing/mt06-GroupBuyDetails.png) |
| MT07 | Add items to cart | Items are added with correct quantities and prices. | Added Successfully | Passed | ![alt text](manual_testing/mt07-AddToCart.png) |
| MT08 | Update shopping cart | Cart changes are saved correctly. | Updated | Passed | ![alt text](manual_testing/mt08-UpdateCart.png) |

### 3.3 Organizer Features

| Test ID | Test Scenario | Expected Result | Actual Result | Status | Evidence |
|---|---|---|---|---|---|
| MT09 | Create a group buy | A new group buy is created successfully. | Created new group by | Passed | ![alt text](manual_testing/mt09-newGroupBuy.png) |
| MT10 | Update group information | Updated information is saved correctly. | New info saved | Passed | ![alt text](manual_testing/mt10-UpdateInfo.png) |
| MT11 | Manage products | Products can be added, updated and removed from sale. | Edited Successfully | Passed | ![alt text](manual_testing/mt11-EditItem.png) |
| MT12 | Duplicate and close a group | The group is duplicated or closed successfully. | closed successsfully | Passed | ![alt text](manual_testing/mt12-closeGroupBuy.png) |

### 3.4 Order Management

| Test ID | Test Scenario | Expected Result | Actual Result | Status | Evidence |
|---|---|---|---|---|---|
| MT13 | Pay for an order | Order status is updated correctly. | Paid | Passed | ![alt text](manual_testing/mt13-payOrder.png) |
| MT14 | Organizer processes an order | Order status changes according to the workflow. | Checked Order Status | Passed | ![alt text](manual_testing/mt14-ProcesOrder.png) |
| MT15 | Cancel an order | Order and inventory are updated correctly. | cancelled | Passed | ![alt text](manual_testing/mt15-cancelOrder.png) |

### 3.5 Messaging

| Test ID | Test Scenario | Expected Result | Actual Result | Status | Evidence |
|---|---|---|---|---|---|
| MT16 | Send messages | Messages can be sent and received. | Msg received and sent | Passed | ![alt text](manual_testing/mt16-Messges.png) |
| MT17 | View notifications | Notifications are displayed and read status is updated. | Notifications received | Passed | ![alt text](manual_testing/mt17-notifications.png) |

### 3.6 Profile and User Interface

| Test ID | Test Scenario | Expected Result | Actual Result | Status | Evidence |
|---|---|---|---|---|---|
| MT18 | Update profile | Profile changes are saved and persist after refresh. | Pending | Not Tested | ![alt text](manual_testing/mt18-profile.png) |

## 4. Responsive UI Checks

| Test ID | Screen Size | Areas Checked | Result | Evidence |
|---|---|---|---|---|
| UI01 | Desktop (1366px) | Navigation, forms, product cards, cart | success display | — |


## 5. Known Bugs and Issues

| Bug ID | Description | Severity | Status |
|---|---|---|---|
| — | No issues recorded yet. | — | — |

## 6. Test Summary

| Metric | Result |
|---|---|
| Total Manual Test Cases | 18 |
| Passed | 18 |
| Failed | 0 |
| Not Tested | 0 |

## 7. Notes

All test results will be recorded after manual execution. Screenshots will be retained as testing evidence.