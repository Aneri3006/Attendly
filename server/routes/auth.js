import express from 'express';
import bcrypt from 'bcryptjs';
import { getDb } from '../db.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { config } from '../config.js';
import { getDatePartsInTz, isWorkingDay } from '../services/attendanceRules.js';

const router = express.Router();

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const db = getDb();
    const { rows } = await db.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [
      email.trim(),
    ]);

    if (!rows.length || !rows[0].is_active) {
      return res.status(401).json({ error: 'Invalid credentials or account deactivated.' });
    }

    const user = rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    let student = null;
    if (user.role === 'student') {
      const sRes = await db.query('SELECT * FROM students WHERE user_id = $1', [user.id]);
      student = sRes.rows[0] || null;
      if (!student || !student.is_active) {
        return res.status(403).json({ error: 'Student account is inactive.' });
      }
    }

    const token = signToken(user);
    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
      },
      student,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const now = new Date();
    const nowParts = getDatePartsInTz(now, config.timezone);
    res.json({
      user: req.user,
      student: req.student || null,
      serverTime: {
        iso: now.toISOString(),
        date: nowParts.dateStr,
        time: nowParts.timeStr,
        weekday: nowParts.weekdayName,
        isWorkingDay: isWorkingDay(nowParts.dayOfWeek),
        timezone: config.timezone,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/demo-accounts', (_req, res) => {
  res.json({
    accounts: [
      {
        label: 'Admin / HR',
        role: 'admin',
        email: 'admin@technova.in',
        password: 'Password@123',
      },
      {
        label: 'Management',
        role: 'management',
        email: 'management@technova.in',
        password: 'Password@123',
      },
      {
        label: 'Student (Aarav Patel)',
        role: 'student',
        email: 'aarav.patel@intern.technova.in',
        password: 'Password@123',
      },
      {
        label: 'Student (Priya Sharma)',
        role: 'student',
        email: 'priya.sharma@intern.technova.in',
        password: 'Password@123',
      },
    ],
  });
});

export default router;
