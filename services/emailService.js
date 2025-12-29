const nodemailer = require('nodemailer');
const logger = require('../utils/logger');

// Create reusable transporter
// For production, use real SMTP credentials
// For development, we'll use a test account or environment variables
let transporter;

const initializeTransporter = async () => {
  // Check if we have SMTP credentials in environment
  if (process.env.SMTP_HOST && process.env.SMTP_USER) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: process.env.SMTP_PORT || 587,
      secure: process.env.SMTP_SECURE === 'true', // true for 465, false for other ports
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
    logger.info('Email transporter initialized with SMTP credentials');
  } else if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
    // Gmail option
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD
      }
    });
    logger.info('Email transporter initialized with Gmail');
  } else {
    // Create a test account for development
    try {
      const testAccount = await nodemailer.createTestAccount();
      transporter = nodemailer.createTransport({
        host: 'smtp.ethereal.email',
        port: 587,
        secure: false,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass
        }
      });
      logger.info(`Email transporter initialized with Ethereal test account: ${testAccount.user}`);
    } catch (error) {
      logger.warn('Could not create email transporter. Email notifications disabled.');
      transporter = null;
    }
  }
};

// Initialize on module load
initializeTransporter();

// Email templates
const templates = {
  leaveSubmitted: (studentName, leaveDetails) => ({
    subject: '📋 Leave Request Submitted Successfully',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #3B82F6 0%, #8B5CF6 100%); color: white; padding: 30px; border-radius: 10px 10px 0 0; text-align: center; }
          .content { background: #f8fafc; padding: 30px; border: 1px solid #e2e8f0; }
          .footer { background: #1e293b; color: #94a3b8; padding: 20px; text-align: center; border-radius: 0 0 10px 10px; font-size: 12px; }
          .details-box { background: white; border-radius: 8px; padding: 20px; margin: 20px 0; border-left: 4px solid #3B82F6; }
          .status-badge { display: inline-block; padding: 5px 15px; border-radius: 20px; background: #FEF3C7; color: #92400E; font-weight: 600; }
          .btn { display: inline-block; padding: 12px 30px; background: #3B82F6; color: white; text-decoration: none; border-radius: 8px; margin-top: 15px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1 style="margin:0;">Leave Request Submitted</h1>
            <p style="margin:10px 0 0 0; opacity:0.9;">Your request is being processed</p>
          </div>
          <div class="content">
            <p>Hello <strong>${studentName}</strong>,</p>
            <p>Your leave request has been submitted successfully and is now pending review.</p>
            
            <div class="details-box">
              <h3 style="margin-top:0; color:#3B82F6;">📝 Leave Details</h3>
              <p><strong>Reason:</strong> ${leaveDetails.reason}</p>
              <p><strong>From:</strong> ${new Date(leaveDetails.startDate).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
              <p><strong>To:</strong> ${new Date(leaveDetails.endDate).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
              <p><strong>Status:</strong> <span class="status-badge">⏳ Pending</span></p>
            </div>
            
            <p>You will receive another email once your leave request has been reviewed by your teacher.</p>
            
            <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}" class="btn">View Dashboard</a>
          </div>
          <div class="footer">
            <p>Leave Portal System</p>
            <p>This is an automated message. Please do not reply.</p>
          </div>
        </div>
      </body>
      </html>
    `
  }),

  leaveApproved: (studentName, leaveDetails, teacherName, comment) => ({
    subject: '✅ Leave Request Approved!',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #10B981 0%, #059669 100%); color: white; padding: 30px; border-radius: 10px 10px 0 0; text-align: center; }
          .content { background: #f8fafc; padding: 30px; border: 1px solid #e2e8f0; }
          .footer { background: #1e293b; color: #94a3b8; padding: 20px; text-align: center; border-radius: 0 0 10px 10px; font-size: 12px; }
          .details-box { background: white; border-radius: 8px; padding: 20px; margin: 20px 0; border-left: 4px solid #10B981; }
          .status-badge { display: inline-block; padding: 5px 15px; border-radius: 20px; background: #D1FAE5; color: #065F46; font-weight: 600; }
          .comment-box { background: #E0F2FE; border-radius: 8px; padding: 15px; margin: 15px 0; border-left: 4px solid #0EA5E9; }
          .btn { display: inline-block; padding: 12px 30px; background: #10B981; color: white; text-decoration: none; border-radius: 8px; margin-top: 15px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1 style="margin:0;">🎉 Leave Approved!</h1>
            <p style="margin:10px 0 0 0; opacity:0.9;">Great news about your leave request</p>
          </div>
          <div class="content">
            <p>Hello <strong>${studentName}</strong>,</p>
            <p>Good news! Your leave request has been <strong>approved</strong>.</p>
            
            <div class="details-box">
              <h3 style="margin-top:0; color:#10B981;">📝 Leave Details</h3>
              <p><strong>Reason:</strong> ${leaveDetails.reason}</p>
              <p><strong>From:</strong> ${new Date(leaveDetails.startDate).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
              <p><strong>To:</strong> ${new Date(leaveDetails.endDate).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
              <p><strong>Status:</strong> <span class="status-badge">✅ Approved</span></p>
              <p><strong>Approved by:</strong> ${teacherName}</p>
            </div>
            
            ${comment ? `
            <div class="comment-box">
              <h4 style="margin-top:0; color:#0369A1;">💬 Teacher's Comment</h4>
              <p style="margin-bottom:0;">"${comment}"</p>
            </div>
            ` : ''}
            
            <p>Enjoy your time off! 🌟</p>
            
            <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}" class="btn">View Dashboard</a>
          </div>
          <div class="footer">
            <p>Leave Portal System</p>
            <p>This is an automated message. Please do not reply.</p>
          </div>
        </div>
      </body>
      </html>
    `
  }),

  leaveRejected: (studentName, leaveDetails, teacherName, comment) => ({
    subject: '❌ Leave Request Rejected',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #EF4444 0%, #DC2626 100%); color: white; padding: 30px; border-radius: 10px 10px 0 0; text-align: center; }
          .content { background: #f8fafc; padding: 30px; border: 1px solid #e2e8f0; }
          .footer { background: #1e293b; color: #94a3b8; padding: 20px; text-align: center; border-radius: 0 0 10px 10px; font-size: 12px; }
          .details-box { background: white; border-radius: 8px; padding: 20px; margin: 20px 0; border-left: 4px solid #EF4444; }
          .status-badge { display: inline-block; padding: 5px 15px; border-radius: 20px; background: #FEE2E2; color: #991B1B; font-weight: 600; }
          .comment-box { background: #FEF3C7; border-radius: 8px; padding: 15px; margin: 15px 0; border-left: 4px solid #F59E0B; }
          .btn { display: inline-block; padding: 12px 30px; background: #3B82F6; color: white; text-decoration: none; border-radius: 8px; margin-top: 15px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1 style="margin:0;">Leave Request Rejected</h1>
            <p style="margin:10px 0 0 0; opacity:0.9;">Please review the details below</p>
          </div>
          <div class="content">
            <p>Hello <strong>${studentName}</strong>,</p>
            <p>Unfortunately, your leave request has been <strong>rejected</strong>.</p>
            
            <div class="details-box">
              <h3 style="margin-top:0; color:#EF4444;">📝 Leave Details</h3>
              <p><strong>Reason:</strong> ${leaveDetails.reason}</p>
              <p><strong>From:</strong> ${new Date(leaveDetails.startDate).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
              <p><strong>To:</strong> ${new Date(leaveDetails.endDate).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
              <p><strong>Status:</strong> <span class="status-badge">❌ Rejected</span></p>
              <p><strong>Reviewed by:</strong> ${teacherName}</p>
            </div>
            
            ${comment ? `
            <div class="comment-box">
              <h4 style="margin-top:0; color:#B45309;">💬 Teacher's Feedback</h4>
              <p style="margin-bottom:0;">"${comment}"</p>
            </div>
            ` : ''}
            
            <p>If you believe this was an error or need to discuss, please contact your teacher directly.</p>
            
            <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}" class="btn">Submit New Request</a>
          </div>
          <div class="footer">
            <p>Leave Portal System</p>
            <p>This is an automated message. Please do not reply.</p>
          </div>
        </div>
      </body>
      </html>
    `
  }),

  newLeaveNotificationTeacher: (teacherName, studentName, leaveDetails) => ({
    subject: `📬 New Leave Request from ${studentName}`,
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #8B5CF6 0%, #6366F1 100%); color: white; padding: 30px; border-radius: 10px 10px 0 0; text-align: center; }
          .content { background: #f8fafc; padding: 30px; border: 1px solid #e2e8f0; }
          .footer { background: #1e293b; color: #94a3b8; padding: 20px; text-align: center; border-radius: 0 0 10px 10px; font-size: 12px; }
          .details-box { background: white; border-radius: 8px; padding: 20px; margin: 20px 0; border-left: 4px solid #8B5CF6; }
          .btn { display: inline-block; padding: 12px 30px; background: #8B5CF6; color: white; text-decoration: none; border-radius: 8px; margin-top: 15px; }
          .btn-approve { background: #10B981; margin-right: 10px; }
          .btn-reject { background: #EF4444; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1 style="margin:0;">New Leave Request</h1>
            <p style="margin:10px 0 0 0; opacity:0.9;">Action Required</p>
          </div>
          <div class="content">
            <p>Hello <strong>${teacherName}</strong>,</p>
            <p>A new leave request has been submitted and requires your review.</p>
            
            <div class="details-box">
              <h3 style="margin-top:0; color:#8B5CF6;">👤 Student Information</h3>
              <p><strong>Name:</strong> ${studentName}</p>
              <p><strong>Reason:</strong> ${leaveDetails.reason}</p>
              <p><strong>From:</strong> ${new Date(leaveDetails.startDate).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
              <p><strong>To:</strong> ${new Date(leaveDetails.endDate).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
            </div>
            
            <p>Please log in to the dashboard to review and take action on this request.</p>
            
            <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}" class="btn">Review Request</a>
          </div>
          <div class="footer">
            <p>Leave Portal System</p>
            <p>This is an automated message. Please do not reply.</p>
          </div>
        </div>
      </body>
      </html>
    `
  })
};

// Send email function
const sendEmail = async (to, template, data) => {
  if (!transporter) {
    logger.warn('Email transporter not initialized. Skipping email.');
    return { success: false, message: 'Email service not configured' };
  }

  try {
    const emailContent = templates[template](...data);
    
    const mailOptions = {
      from: `"Leave Portal" <${process.env.SMTP_USER || process.env.GMAIL_USER || 'noreply@leaveportal.com'}>`,
      to,
      subject: emailContent.subject,
      html: emailContent.html
    };

    const info = await transporter.sendMail(mailOptions);
    
    logger.info(`Email sent successfully to ${to}: ${info.messageId}`);
    
    // For Ethereal test emails, log the preview URL
    if (info.messageId && transporter.options?.host === 'smtp.ethereal.email') {
      logger.info(`Preview URL: ${nodemailer.getTestMessageUrl(info)}`);
    }

    return { success: true, messageId: info.messageId };
  } catch (error) {
    logger.error(`Error sending email to ${to}: ${error.message}`);
    return { success: false, error: error.message };
  }
};

// Export functions
module.exports = {
  sendEmail,
  
  // Convenience methods
  sendLeaveSubmittedEmail: async (studentEmail, studentName, leaveDetails) => {
    return sendEmail(studentEmail, 'leaveSubmitted', [studentName, leaveDetails]);
  },

  sendLeaveApprovedEmail: async (studentEmail, studentName, leaveDetails, teacherName, comment) => {
    return sendEmail(studentEmail, 'leaveApproved', [studentName, leaveDetails, teacherName, comment]);
  },

  sendLeaveRejectedEmail: async (studentEmail, studentName, leaveDetails, teacherName, comment) => {
    return sendEmail(studentEmail, 'leaveRejected', [studentName, leaveDetails, teacherName, comment]);
  },

  sendNewLeaveNotificationToTeacher: async (teacherEmail, teacherName, studentName, leaveDetails) => {
    return sendEmail(teacherEmail, 'newLeaveNotificationTeacher', [teacherName, studentName, leaveDetails]);
  }
};
