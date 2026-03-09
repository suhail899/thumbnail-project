import express, { Request, Response } from 'express';
import cors from 'cors'
import 'dotenv/config'
import { v2 as cloudinary } from 'cloudinary';
import connectDB from './configs/db.js';
import session from 'express-session'
import MongoStore from 'connect-mongo'
import AuthRouter from './routes/AuthRoutes.js';
import ThumbnailRouter from './routes/ThumbnailRoutes.js';
import UserRouter from './routes/UserRoutes.js';

// Configure Cloudinary
cloudinary.config({
    secure: true
});

declare module 'express-session' {
    interface SessionData {
        isLoggedIn: boolean;
        userId: string
    }
}

const app = express();

// Connect to DB without blocking server startup
let dbConnected = false;
connectDB().then(connected => {
    dbConnected = connected;
}).catch(err => console.error('Failed to connect to MongoDB:', err))

app.use(cors({
    origin: ['http://localhost:5173', 'http://localhost:3000'],
    credentials: true
}))

app.set('trust proxy', 1)

// Use MongoDB store if available, otherwise use memory store
const sessionConfig: any = {
    secret: process.env.SESSION_SECRET as string,
    resave: false,
    saveUninitialized: false,
    cookie: {
        maxAge: 1000 * 60 * 60 * 24 * 7,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
        path: '/'
    }
};

// Try to use MongoDB store if connected, otherwise use default memory store
if (process.env.MONGODB_URI) {
    try {
        sessionConfig.store = MongoStore.create({
            mongoUrl: process.env.MONGODB_URI as string,
            collectionName: 'sessions',
            touchAfter: 24 * 3600 // prevent unnecessary session updates
        })
    } catch (err) {
        console.warn('⚠️  Could not create MongoDB session store, using memory store instead')
    }
}

app.use(session(sessionConfig))

app.use(express.json())

app.get('/', (req: Request, res: Response) => {
    res.send('Server is Live!');
});
app.use('/api/auth', AuthRouter)
app.use('/api/thumbnail', ThumbnailRouter)
app.use('/api/user', UserRouter)

const port = process.env.PORT || 3000;

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason)
})

app.listen(port, () => {
    console.log(`Server is running at http://localhost:${port}`);
});