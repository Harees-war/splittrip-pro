# SplitTrip Pro — Full-Stack Group Trip & Expense Manager

A complete, GitHub-ready full-stack web application built with **HTML, CSS, JavaScript, Chart.js, Java (Spring Boot), and MySQL**.

## Features
- **Multi-Screen Web App UI:** Dedicated **Dashboard**, **Expenses**, **Members**, and **Settle Up** views with responsive desktop sidebar, mobile bottom navigation bar, and clean action modals.
- **Dual Mode Support:** Connects automatically to **Spring Boot + MySQL** (`http://localhost:8080`) when running, and gracefully falls back to **Offline Demo Mode (LocalStorage)** if opened directly in a browser.
- **Trip & Budget Management:** Create multiple trips with destination, dates, and budget limits with real-time progress bar alerts.
- **Equal & Custom Bill Splitting:** Split bills equally among selected participants or enter exact custom shares per member.
- **Smart Settlement Engine:** Minimum-transaction "Who Pays Whom" suggestions with UPI IDs, one-click **Mark Paid**, and **Undo** history.
- **Analytics & Exports:** Category doughnut chart, keyword/payer/category filters, **Export CSV**, Print report, and Dark Mode.

## Project Structure
```text
splittrip-pro-fullstack/
├── .gitignore
├── README.md
├── database/
│   └── schema.sql
├── backend/
│   ├── pom.xml
│   └── src/main/resources/application.properties
│   └── src/main/java/com/example/splitbill/...
└── frontend/
    ├── index.html
    ├── style.css
    └── script.js
```

## Quick Start
1. **Database:** Start MySQL (`split_bill_db` auto-creates on startup, or run `database/schema.sql`).
2. **Backend:** Update `spring.datasource.password` in `backend/src/main/resources/application.properties` and run `mvn spring-boot:run` inside `backend/`.
3. **Frontend:** Open `frontend/index.html` in your browser.
