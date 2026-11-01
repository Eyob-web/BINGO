import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const uri = process.env.MONGO_URI || '';

async function testConnection() {
  console.log('Testing connection to MongoDB Atlas...');
  console.log('URI used:', uri.replace(/:([^:@]+)@/, ':****@')); // Hides password in logs

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000 // Timeout after 5 seconds if it fails
    });
    console.log('🟢 SUCCESS: Successfully connected to MongoDB Atlas!');
    await mongoose.connection.close();
    process.exit(0);
  } catch (error: any) {
    console.error('🔴 CONNECTION FAILED:');
    console.error(error.message);
    process.exit(1);
  }
}

testConnection();