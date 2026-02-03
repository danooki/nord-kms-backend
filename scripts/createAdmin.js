/**
 * Script to create the first admin user
 * Usage: node scripts/createAdmin.js <email> <password>
 * 
 * This script creates an admin user directly in the database.
 * After running this, you can log in with the admin credentials.
 */

import dotenv from 'dotenv';
import { connectDB, getDB } from '../db/config.js';
import bcrypt from 'bcryptjs';

dotenv.config();

async function createAdmin() {
  const email = process.argv[2];
  const password = process.argv[3];

  if (!email || !password) {
    console.error('Usage: node scripts/createAdmin.js <email> <password>');
    console.error('Example: node scripts/createAdmin.js admin@example.com mypassword123');
    process.exit(1);
  }

  // Email format validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    console.error('Error: Invalid email format');
    process.exit(1);
  }

  // Password length validation
  if (password.length < 6) {
    console.error('Error: Password must be at least 6 characters long');
    process.exit(1);
  }

  try {
    await connectDB();
    console.log('Connected to database');

    const db = await getDB();
    const normalizedEmail = email.toLowerCase().trim();

    // Check if user already exists
    const existingUser = await db.collection('users').findOne({ email: normalizedEmail });
    if (existingUser) {
      console.log(`User with email ${normalizedEmail} already exists.`);
      
      // Update to admin if not already admin
      if (existingUser.role !== 'admin') {
        const passwordHash = await bcrypt.hash(password, 10);
        await db.collection('users').updateOne(
          { email: normalizedEmail },
          { 
            $set: { 
              role: 'admin',
              passwordHash,
              updatedAt: new Date()
            }
          }
        );
        console.log(`User ${normalizedEmail} has been updated to admin role.`);
      } else {
        // Update password if already admin
        const passwordHash = await bcrypt.hash(password, 10);
        await db.collection('users').updateOne(
          { email: normalizedEmail },
          { 
            $set: { 
              passwordHash,
              updatedAt: new Date()
            }
          }
        );
        console.log(`Admin user ${normalizedEmail} password has been updated.`);
      }
      process.exit(0);
    }

    // Create new admin user
    const passwordHash = await bcrypt.hash(password, 10);
    const result = await db.collection('users').insertOne({
      email: normalizedEmail,
      passwordHash,
      role: 'admin',
      createdAt: new Date(),
      updatedAt: new Date()
    });

    console.log(`\n✅ Admin user created successfully!`);
    console.log(`   Email: ${normalizedEmail}`);
    console.log(`   Role: admin`);
    console.log(`   User ID: ${result.insertedId.toString()}\n`);
    console.log('You can now log in with these credentials.\n');

    process.exit(0);
  } catch (error) {
    console.error('Error creating admin user:', error);
    process.exit(1);
  }
}

createAdmin();
