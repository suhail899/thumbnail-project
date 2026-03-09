import mongoose from 'mongoose';

const connectDB = async () => {
    const maxRetries = 3;
    let retries = 0;
    let errorHandler: ((err: any) => void) | null = null;
    
    const attemptConnection = async () => {
        try {
            // Only set listeners on first attempt
            if (retries === 0) {
                mongoose.connection.once('connected', () => {
                    console.log('✅ MongoDB connected')
                    // Remove error handler once connected
                    if (errorHandler) {
                        mongoose.connection.removeListener('error', errorHandler)
                    }
                })
                
                errorHandler = (err: any) => {
                    console.error('MongoDB connection error:', err)
                }
                mongoose.connection.on('error', errorHandler)
            }
            
            await mongoose.connect(process.env.MONGODB_URI as string)
            return true;
        } catch (error) {
            console.error(`❌ Error connecting to MongoDB (attempt ${retries + 1}/${maxRetries}):`, error)
            retries++;
            
            if (retries < maxRetries) {
                // Retry after 5 seconds
                console.log(`⏳ Retrying connection in 5 seconds...`)
                await new Promise(resolve => setTimeout(resolve, 5000))
                return attemptConnection();
            }
            
            console.log('⚠️  Failed to connect to MongoDB after retries. Server will continue without database.')
            // Remove ALL error handlers to prevent unhandled rejection
            if (errorHandler) {
                mongoose.connection.removeAllListeners('error')
            }
            // Add a generic error handler to suppress unhandled errors
            mongoose.connection.on('error', () => {
                // Silently ignore connection errors after retries exhausted
            })
            return false;
        }
    }
    
    await attemptConnection();
}

export default connectDB;