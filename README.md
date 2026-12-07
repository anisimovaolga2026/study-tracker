# StudyTracker V2 — MongoDB

Система управління навчанням студентської групи: спільні предмети й завдання для всієї групи, особистий прогрес кожного студента та зберігання навчальних файлів (PDF, DOCX, зображення) безпосередньо в базі даних.

**Демо:** https://studytracker-web-lx6h.onrender.com · API: https://studytracker-api-rqer.onrender.com/docs

Це друга версія проєкту, побудована на документоорієнтованій БД **MongoDB**. Перша версія (V1) реалізована на реляційній PostgreSQL. Перехід до MongoDB зумовлений потребою зберігати файли, прив'язані до предметів.

> Практична робота № 1 з дисципліни «Проектування інформаційно-комунікаційних систем з розподіленими та нереляційними базами даних», КПІ ім. Ігоря Сікорського, 2026.
> Авторка: Анісімова Ольга Олександрівна, група ІП-з51мп.

## Можливості

- **Спільний простір групи** — загальні предмети та завдання, які бачать усі студенти
- **Рольова модель** — адмін (староста) керує загальними предметами, завданнями й викладачами; студенти — власними предметами. Нотатки й файли в загальних предметах може додавати кожен, а змінювати чи видаляти — автор або адмін. Адміном автоматично стає перший зареєстрований користувач
- **Особистий кабінет** — кожен студент відмічає власний статус і оцінку по завданнях; інші цього не бачать
- **Авторизація** — JWT Bearer Token
- **Файли** — завантаження PDF, DOCX, зображень (клік або drag-and-drop), зберігання у документі предмету як BinData, скачування

## Технології

| Компонент | Технологія |
|---|---|
| Frontend | React 18, Vite, React Router, Axios |
| Backend | FastAPI, Uvicorn, Pydantic |
| Хостинг | Render (backend + static frontend), MongoDB Atlas |
| База даних | MongoDB Atlas + Motor (асинхронний драйвер) |
| Авторизація | JWT Bearer Token |

## Модель даних

Три колекції:

| Колекція | Призначення |
|---|---|
| `users` | Облікові записи: username, email, hashed_password, is_admin |
| `subjects` | Предмети з усіма вкладеними даними: teacher, assignments, notes, files |
| `user_progress` | Особистий прогрес: username, subject_id, assignment_id, status, grade, updated_at |

Предмет — центральний документ, який містить усе пов'язане з ним:

```json
{
  "_id": "ObjectId(...)",
  "name": "Теорія мов програмування",
  "is_shared": true,
  "owner": "OlgaA",
  "teacher": { "name": "Іванов І.І.", "department": "Кафедра ОТ" },
  "assignments": [ { "id": "uuid", "title": "ЛР 1", "status": "pending" } ],
  "notes":       [ { "id": "uuid", "title": "Конспект", "author": "OlgaA" } ],
  "files":       [ { "id": "uuid", "filename": "lecture.pdf", "data": "BinData(...)", "size": 1048576 } ]
}
```

> Обмеження: розмір документа MongoDB — до 16 МБ, тому один файл і всі файли предмету разом обмежені 15 МБ. Для більших обсягів слід використовувати GridFS або окреме файлове сховище.

## Вимоги

- Python 3.11
- Node.js 20+
- Акаунт на [MongoDB Atlas](https://cloud.mongodb.com) (достатньо безкоштовного кластера M0)

## Запуск

### 1. Backend (порт 8001)

```bash
cd backend
py -3.11 -m pip install -r requirements.txt
```

Скопіюйте `backend/.env.example` у `backend/.env` і заповніть значення:

```
MONGODB_URL=mongodb+srv://user:password@cluster.mongodb.net/
MONGODB_DB=studytracker_v2
SECRET_KEY=change-me-to-a-long-random-string
```

Необов'язково: `CORS_ORIGINS` — дозволені адреси фронтенду через кому (за замовчуванням `*`).

| Змінна | Призначення |
|---|---|
| `MONGODB_URL` | Рядок підключення до кластера MongoDB Atlas |
| `MONGODB_DB` | Назва бази даних (за замовчуванням `studytracker_v2`) |
| `SECRET_KEY` | Ключ для підпису JWT-токенів. Згенерувати: `py -c "import secrets; print(secrets.token_hex(32))"` |

Запуск:

```bash
py -3.11 -m uvicorn main:app --reload --host 0.0.0.0 --port 8001
```

Документація API (Swagger UI): http://localhost:8001/docs

### 2. Frontend (порт 5174)

В окремому терміналі:

```bash
cd frontend
npm install
npm run dev
```

Застосунок: http://localhost:5174

Колекції в MongoDB створюються автоматично при першому записі.

Локально фронтенд звертається до `/api`, а Vite проксіює ці запити на `http://127.0.0.1:8001`.

## Деплой на Render

У репозиторії є `render.yaml` — Blueprint, який створює два сервіси на безкоштовному тарифі [Render](https://render.com):

| Сервіс | Що це |
|---|---|
| `studytracker-api` | Backend (FastAPI) |
| `studytracker-web` | Frontend (статичний сайт) |

1. **MongoDB Atlas** → Network Access → Add IP Address → `0.0.0.0/0` (у Render безкоштовного тарифу немає фіксованих IP).
2. **Render** → увійти через GitHub → New → Blueprint → обрати цей репозиторій.
3. Заповнити змінні:
   - `MONGODB_URL` — рядок підключення з Atlas;
   - `CORS_ORIGINS` — адреса фронтенду, напр. `https://studytracker-web.onrender.com`;
   - `VITE_API_URL` — адреса бекенду з `/api`, напр. `https://studytracker-api.onrender.com/api`.
4. Якщо Render дав сервісам інші адреси, виправте `CORS_ORIGINS` і `VITE_API_URL` у налаштуваннях сервісів і зробіть Manual Deploy фронтенду (змінні `VITE_*` вшиваються під час збірки).
5. Одразу зареєструйтеся першим — перший користувач стає адміном.

Безкоштовний бекенд засинає після 15 хв без запитів, тож перше відкриття після паузи може тривати до хвилини.

## API

| Метод | URL | Опис |
|---|---|---|
| POST | `/api/auth/register` | Реєстрація (перший користувач — адмін) |
| POST | `/api/auth/login` | Логін, отримання JWT |
| GET | `/api/auth/me` | Поточний користувач |
| GET / POST | `/api/subjects/` | Список і створення предметів |
| GET / PUT / DELETE | `/api/subjects/{sid}` | Предмет: перегляд, редагування, видалення |
| PUT / DELETE | `/api/subjects/{sid}/teacher` | Викладач предмету |
| POST | `/api/subjects/{sid}/assignments` | Додати завдання |
| PUT / DELETE | `/api/subjects/{sid}/assignments/{aid}` | Редагувати / видалити завдання |
| POST | `/api/subjects/{sid}/notes` | Додати нотатку |
| PUT / DELETE | `/api/subjects/{sid}/notes/{nid}` | Редагувати / видалити нотатку |
| POST | `/api/subjects/{sid}/files` | Завантажити файл |
| GET | `/api/subjects/{sid}/files/{fid}/download` | Скачати файл |
| DELETE | `/api/subjects/{sid}/files/{fid}` | Видалити файл |
| GET | `/api/progress/` | Увесь особистий прогрес користувача |
| PUT | `/api/progress/{subject_id}/{assignment_id}` | Зберегти статус і оцінку (upsert) |

Повний опис з можливістю виконати запити — у Swagger UI: http://localhost:8001/docs
