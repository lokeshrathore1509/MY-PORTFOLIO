const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const Setting = require('../models/Setting');
const ResumeFile = require('../models/ResumeFile');
const { getIsConnected } = require('../config/db');
const { cloudinary, isCloudinaryConfigured } = require('../config/cloudinary');
const { defaultSettings } = require('../seed/initialSeedData');

const VALID_RESUME_TYPES = {
  frontend: {
    label: 'Frontend Resume',
    defaultDownloadName: 'Lokesh_Kumar_Rathore_Frontend_Resume.pdf',
  },
  fullstack: {
    label: 'Full Stack Resume',
    defaultDownloadName: 'Lokesh_Kumar_Rathore_FullStack_Resume.pdf',
  },
};

let memorySettings = {
  ...defaultSettings,
  resumes: {
    frontend: { ...defaultSettings.resumes.frontend },
    fullstack: { ...defaultSettings.resumes.fullstack },
  },
};

const emptyResumeSlot = () => ({
  url: '',
  publicId: null,
  originalName: '',
  updatedAt: null,
});

const getOrCreateSetting = async () => {
  let setting = await Setting.findOne();
  if (!setting) {
    setting = await Setting.create(defaultSettings);
  }
  if (!setting.resumes) {
    setting.resumes = { frontend: emptyResumeSlot(), fullstack: emptyResumeSlot() };
  }
  return setting;
};

const removeStoredResumeAsset = async (existing) => {
  if (!existing) return;

  if (existing.publicId && isCloudinaryConfigured) {
    await cloudinary.uploader
      .destroy(existing.publicId, { resource_type: 'raw' })
      .catch((err) => console.warn('Cloudinary resume cleanup warning:', err.message));
  }

  if (existing.url && existing.url.startsWith('/uploads/')) {
    const uploadsRoot = path.resolve(__dirname, '../uploads');
    const localPath = path.resolve(__dirname, '..', existing.url.replace(/^\/+/, ''));
    if (localPath.startsWith(uploadsRoot) && fs.existsSync(localPath)) {
      fs.unlinkSync(localPath);
    }
  }
};

// @route   GET /api/settings
// @desc    Get public portfolio settings (availability, contact links, headline, resumes)
// @access  Public
const getSettings = async (req, res) => {
  try {
    if (getIsConnected()) {
      const setting = await getOrCreateSetting();
      if (
        setting.linkedinUrl === 'https://www.linkedin.com/in/lokeshrathore/' ||
        setting.linkedinUrl === 'https://www.linkedin.com/in/lokeshrathore'
      ) {
        setting.linkedinUrl = 'https://www.linkedin.com/in/lokesh-rathore-220lr4644';
        await setting.save().catch(() => { });
      }
      return res.status(200).json({ success: true, data: setting });
    }

    return res.status(200).json({ success: true, data: memorySettings });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @route   PUT /api/settings
// @desc    Update portfolio settings
// @access  Private (Admin only)
const updateSettings = async (req, res) => {
  try {
    const { resumes: _ignoredResumes, ...updates } = req.body;

    if (getIsConnected()) {
      const setting = await getOrCreateSetting();
      Object.assign(setting, updates);
      setting.updatedAt = new Date();
      await setting.save();
      return res.status(200).json({ success: true, message: 'Settings updated successfully.', data: setting });
    }

    memorySettings = { ...memorySettings, ...updates, updatedAt: new Date() };
    return res.status(200).json({ success: true, message: 'Settings updated successfully.', data: memorySettings });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @route   POST /api/settings/resume/:type
// @desc    Upload or replace Frontend / Full Stack resume PDF
// @access  Private (Admin only)
const uploadResume = async (req, res) => {
  const { type } = req.params;
  const meta = VALID_RESUME_TYPES[type];

  if (!meta) {
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    return res.status(400).json({
      success: false,
      message: 'Invalid resume type. Must be "frontend" or "fullstack".',
    });
  }

  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'Please select a PDF file to upload.',
    });
  }

  try {
    const originalName = req.file.originalname || meta.defaultDownloadName;
    const now = new Date();

    if (getIsConnected()) {
      const fileBuffer = await fs.promises.readFile(req.file.path);

      await ResumeFile.findOneAndUpdate(
        { type },
        {
          type,
          data: fileBuffer,
          contentType: req.file.mimetype || 'application/pdf',
          originalName,
          size: fileBuffer.length,
          updatedAt: now,
        },
        { upsert: true, new: true }
      );

      if (fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }

      const setting = await getOrCreateSetting();
      await removeStoredResumeAsset(setting.resumes?.[type]);
      setting.resumes[type] = {
        url: `/api/settings/resume/${type}/download`,
        publicId: null,
        originalName,
        updatedAt: now,
      };
      setting.markModified('resumes');
      setting.updatedAt = now;
      await setting.save();
      return res.status(200).json({
        success: true,
        message: `${meta.label} uploaded successfully.`,
        data: setting,
      });
    }

    const nextSlot = {
      url: `/uploads/resumes/${req.file.filename}`,
      publicId: null,
      originalName,
      updatedAt: now,
    };

    await removeStoredResumeAsset(memorySettings.resumes?.[type]);
    memorySettings.resumes[type] = nextSlot;
    memorySettings.updatedAt = now;
    return res.status(200).json({
      success: true,
      message: `${meta.label} uploaded successfully.`,
      data: memorySettings,
    });
  } catch (error) {
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @route   DELETE /api/settings/resume/:type
// @desc    Remove Frontend / Full Stack resume PDF
// @access  Private (Admin only)
const deleteResume = async (req, res) => {
  const { type } = req.params;
  const meta = VALID_RESUME_TYPES[type];

  if (!meta) {
    return res.status(400).json({
      success: false,
      message: 'Invalid resume type. Must be "frontend" or "fullstack".',
    });
  }

  try {
    if (getIsConnected()) {
      const setting = await getOrCreateSetting();
      await removeStoredResumeAsset(setting.resumes?.[type]);
      await ResumeFile.deleteOne({ type });
      setting.resumes[type] = emptyResumeSlot();
      setting.markModified('resumes');
      setting.updatedAt = new Date();
      await setting.save();
      return res.status(200).json({
        success: true,
        message: `${meta.label} removed.`,
        data: setting,
      });
    }

    await removeStoredResumeAsset(memorySettings.resumes?.[type]);
    memorySettings.resumes[type] = emptyResumeSlot();
    memorySettings.updatedAt = new Date();
    return res.status(200).json({
      success: true,
      message: `${meta.label} removed.`,
      data: memorySettings,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @route   GET /api/settings/resume/:type/download
// @desc    Download (or inline preview with ?inline=1) Frontend / Full Stack resume PDF
// @access  Public
const downloadResume = async (req, res) => {
  const { type } = req.params;
  const meta = VALID_RESUME_TYPES[type];

  if (!meta) {
    return res.status(400).json({
      success: false,
      message: 'Invalid resume type. Must be "frontend" or "fullstack".',
    });
  }

  try {
    const dbConnected = getIsConnected();
    const setting = dbConnected ? await getOrCreateSetting() : memorySettings;
    const slot = setting?.resumes?.[type];

    if (!slot?.url) {
      return res.status(404).json({
        success: false,
        message: `${meta.label} has not been uploaded yet.`,
      });
    }

    const downloadName = (slot.originalName || meta.defaultDownloadName).replace(/["\r\n]/g, '');
    const safeAsciiName = downloadName.replace(/[^\x20-\x7E]/g, '_') || meta.defaultDownloadName;
    const isInline = req.query.inline === '1' || req.query.inline === 'true';
    const disposition = `${isInline ? 'inline' : 'attachment'}; filename="${safeAsciiName}"; filename*=UTF-8''${encodeURIComponent(downloadName)}`;

    // 1. Serve from MongoDB binary storage (reliable on ephemeral hosts like Render)
    if (dbConnected) {
      const storedFile = await ResumeFile.findOne({ type });
      if (storedFile?.data) {
        res.setHeader('Content-Type', storedFile.contentType || 'application/pdf');
        res.setHeader('Content-Length', storedFile.data.length);
        res.setHeader('Content-Disposition', disposition);
        return res.send(storedFile.data);
      }
    }

    // 2. Serve from local /uploads directory if present
    if (slot.url.startsWith('/uploads/')) {
      const uploadsRoot = path.resolve(__dirname, '../uploads');
      const localPath = path.resolve(__dirname, '..', slot.url.replace(/^\/+/, ''));
      if (!localPath.startsWith(uploadsRoot) || !fs.existsSync(localPath)) {
        return res.status(404).json({
          success: false,
          message: 'Resume file not found on server.',
        });
      }
      if (isInline) {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', disposition);
        return res.sendFile(localPath);
      }
      return res.download(localPath, downloadName);
    }

    if (!/^https?:\/\//i.test(slot.url)) {
      return res.status(404).json({
        success: false,
        message: 'Resume file not found on server.',
      });
    }

    // 3. Stream remote (e.g. legacy Cloudinary) PDF, falling back to signed private_download_url if public PDF delivery is blocked
    let upstream = await fetch(slot.url);
    if (!upstream.ok && slot.publicId && isCloudinaryConfigured) {
      const signedUrl = cloudinary.utils.private_download_url(slot.publicId, '', {
        resource_type: 'raw',
        type: 'upload',
      });
      upstream = await fetch(signedUrl);
    }

    if (!upstream.ok || !upstream.body) {
      return res.status(502).json({
        success: false,
        message: 'Unable to retrieve resume file from storage.',
      });
    }

    const contentLength = upstream.headers.get('content-length');
    if (contentLength) {
      res.setHeader('Content-Length', contentLength);
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', disposition);
    return Readable.fromWeb(upstream.body).pipe(res);
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getSettings,
  updateSettings,
  uploadResume,
  deleteResume,
  downloadResume,
};
