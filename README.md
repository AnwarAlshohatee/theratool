
# TheraTool

TheraTool is an interactive therapy platform designed to help clients practice therapist-recommended activities, track their progress, and build healthy coping skills outside of therapy sessions.

The goal of TheraTool is to bridge the gap between therapy sessions by transforming traditional therapeutic exercises into guided, interactive digital experiences and eventually enabling clients to share their progress with their therapists.

[View Live Site](https://theratool.onrender.com)

## Motivation

Therapy does not end when a session is over. Clients are often encouraged to practice exercises independently, but completing traditional worksheets, maintaining consistency, and tracking progress can be challenging.

TheraTool aims to make these activities more accessible, engaging, and easier to follow while providing clients with a centralized place to reflect on their progress.

## Features

### User Accounts
- User registration and login
- Password hashing
- Session-based authentication
- Protected user-specific activity data

### Deep Breathing
- Guided breathing exercise
- Animated breathing orb
- Inhale, hold, and exhale visual instructions
- Countdown timer
- Before-and-after tension ratings
- Session history and progress tracking

### Reframe (In Development)
An interactive activity inspired by Cognitive Behavioral Therapy (CBT) that guides users through examining and reframing unhelpful thoughts.

- Emotional check-ins
- Identification of unhelpful thoughts
- Recognition of thinking patterns
- Evidence-based reflection
- Development of balanced perspectives
- Before-and-after emotional intensity ratings

### Dashboard
- Activity completion history
- Before-and-after tension ratings
- Personalized progress tracking

## Tech Stack

| Category | Technologies |
| --- | --- |
| Frontend | HTML, CSS, JavaScript, EJS |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Authentication | Express Session, bcryptjs |
| Version Control | Git, GitHub |
| Deployment | Render |

## Project Structure

```text
TheraTool/
├── config/       # Activity configuration
├── models/       # Database schemas and models
├── public/       # Client-side JavaScript and CSS
├── routes/       # Application routes and request handling
├── views/        # EJS templates and reusable partials
├── app.js        # Application entry point
├── package.json  # Dependencies and scripts
└── README.md
```

## Getting Started

### Prerequisites

- Node.js 24
- npm
- MongoDB database

### Installation

1. Clone the repository and navigate into the project directory.

2. Install the dependencies:

```bash
npm install
```

3. Create a `.env` file in the root directory:

```env
MONGODB_URI=your_mongodb_connection_string
SESSION_SECRET=your_secret_at_least_32_characters
PORT=3000
```

4. Start the development server:

```bash
npm run dev
```

5. Open the application at:

http://localhost:3000

## Future Improvements

- Responsive interface using Tailwind CSS
- Audio-guided breathing exercises
- Microphone-based breathing detection
- Additional interactive therapeutic activities
- Reframe session storage and progress visualization
- Client and therapist dashboards
- Therapist-assigned activities
- Consent-based sharing of client progress
- Personalized activity recommendations

## Disclaimer

TheraTool is currently an educational software project designed to support therapeutic practice. It is not intended to diagnose mental health conditions or replace professional mental healthcare.

## Author

**Anwar Alshohatee**

Software Engineer | Resilient Coders
