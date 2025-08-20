import * as fs from 'fs';
import * as path from 'path';

export class WebviewTemplateManager {
  private static templateCache: Map<string, string> = new Map();

  /**
   * Load an HTML template file and cache it
   */
  private static loadTemplate(templatePath: string): string {
    if (!this.templateCache.has(templatePath)) {
      try {
        const content = fs.readFileSync(templatePath, 'utf8');
        this.templateCache.set(templatePath, content);
      } catch (error) {
        console.error('Error loading template:', templatePath, error);
        throw new Error(`Failed to load template: ${templatePath} - ${error}`);
      }
    }
    return this.templateCache.get(templatePath)!;
  }

  /**
   * Get the journal webview HTML content with data substitution
   */
  static getJournalContent(journalData?: any, fileName?: string): string {
    // Use enhanced editor for .bot.json files
    if (fileName && fileName.endsWith('.bot.json')) {
      return this.getEnhancedJournalEditor(journalData, fileName);
    }
    
    // Use original template for other cases
    const templatePath = path.join(__dirname, 'webview', 'journal.html');
    let template = this.loadTemplate(templatePath);

    const hasData = journalData && journalData.entries && journalData.entries.length > 0;
    const entryCount = hasData ? journalData.entries.length : 0;

    // Replace template variables
    template = template.replace('{{ENTRY_COUNT}}', entryCount.toString());
    template = template.replace('{{PROJECT_NAME}}', hasData ? (journalData.metadata?.project || 'Unknown') : 'New Project');
    template = template.replace('{{ENVIRONMENT}}', hasData ? (journalData.metadata?.environment || 'Unknown') : 'dev');
    template = template.replace('{{JOURNAL_DATA}}', JSON.stringify(journalData || null));

    // Handle entries section
    let entriesSection = '';
    if (hasData) {
      const entryItems = journalData.entries.slice(0, 5).map((entry: any) => `
        <div class="entry-item">
          <strong>${entry.title || 'Untitled'}</strong><br>
          <small>Service: ${entry.service || 'Unknown'} | Status: ${entry.status || 'Unknown'}</small>
        </div>
      `).join('');

      const moreEntriesText = journalData.entries.length > 5 
        ? `<p><small>... and ${journalData.entries.length - 5} more entries</small></p>` 
        : '';

      entriesSection = `
        <div class="entry-list">
          <h3>📋 Recent Entries</h3>
          ${entryItems}
          ${moreEntriesText}
        </div>
      `;
    } else {
      entriesSection = `
        <div class="content">
          <p>Welcome to DeployBot!</p>
          <ul>
            <li>Click "New Entry" to create a deployment entry</li>
            <li>Click "Load File" to open an existing .bot.json file</li>
            <li>Click "Test" to test the extension communication</li>
          </ul>
        </div>
      `;
    }

    template = template.replace('{{ENTRIES_SECTION}}', entriesSection);

    return template;
  }

  /**
   * Get enhanced journal editor for .bot.json files
   */
  private static getEnhancedJournalEditor(journalData?: any, fileName?: string): string {
    const templatePath = path.join(__dirname, 'webview', 'journal-editor.html');
    let template = this.loadTemplate(templatePath);

    const hasData = journalData && journalData.entries && journalData.entries.length > 0;
    const entryCount = hasData ? journalData.entries.length : 0;
    
    // Calculate statistics
    const services = hasData ? [...new Set(journalData.entries.map((e: any) => e.service).filter(Boolean))] : [];
    const successCount = hasData ? journalData.entries.filter((e: any) => e.status === 'success').length : 0;
    const failedCount = hasData ? journalData.entries.filter((e: any) => e.status === 'failed').length : 0;

    // Replace template variables
    template = template.replace('{{FILE_NAME}}', fileName || 'Unknown File');
    template = template.replace('{{ENTRY_COUNT}}', entryCount.toString());
    template = template.replace('{{SERVICE_COUNT}}', services.length.toString());
    template = template.replace('{{SUCCESS_COUNT}}', successCount.toString());
    template = template.replace('{{FAILED_COUNT}}', failedCount.toString());
    
    // Metadata replacements
    template = template.replace('{{PROJECT_NAME}}', hasData ? (journalData.metadata?.project || 'Unknown') : 'New Project');
    template = template.replace('{{ENVIRONMENT}}', hasData ? (journalData.metadata?.environment || 'Unknown') : 'dev');
    template = template.replace('{{VERSION}}', hasData ? (journalData.metadata?.version || '1.0') : '1.0');
    template = template.replace('{{CREATED_AT}}', hasData ? (journalData.metadata?.createdAt || 'Unknown') : new Date().toISOString());
    template = template.replace('{{DESCRIPTION}}', hasData ? (journalData.metadata?.description || 'No description') : 'New journal');
    
    template = template.replace('{{JOURNAL_DATA}}', JSON.stringify(journalData || null));

    // Generate entries section
    let entriesSection = '';
    if (hasData && journalData.entries.length > 0) {
      entriesSection = journalData.entries.map((entry: any) => `
        <div class="entry-item" data-entry-id="${entry.id || ''}">
          <div class="entry-actions">
            <button class="action-btn" onclick="editEntry('${entry.id || ''}')" title="Edit">✏️</button>
            <button class="action-btn" onclick="deleteEntry('${entry.id || ''}')" title="Delete">🗑️</button>
          </div>
          <div class="entry-header">
            <div class="entry-title">${entry.title || 'Untitled'}</div>
            <div class="entry-status status-${entry.status || 'unknown'}">${entry.status || 'unknown'}</div>
          </div>
          <div class="entry-meta">
            <strong>Service:</strong> ${entry.service || 'Unknown'} | 
            <strong>Type:</strong> ${entry.type || 'Unknown'} | 
            <strong>Environment:</strong> ${entry.environment || 'Unknown'}<br>
            <strong>Time:</strong> ${entry.timestamp ? new Date(entry.timestamp).toLocaleString() : 'Unknown'}
          </div>
          ${entry.command ? `<div class="entry-command">${entry.command}</div>` : ''}
          ${entry.notes ? `<div style="margin-top: 8px; font-style: italic;">${entry.notes}</div>` : ''}
          ${entry.tags && entry.tags.length > 0 ? `
            <div class="tags">
              ${entry.tags.map((tag: string) => `<span class="tag">${tag}</span>`).join('')}
            </div>
          ` : ''}
        </div>
      `).join('');
    } else {
      entriesSection = `
        <div style="text-align: center; padding: 40px; color: var(--vscode-descriptionForeground);">
          <p>No entries found. Click "Add Entry" to create your first deployment entry.</p>
        </div>
      `;
    }

    template = template.replace('{{ENTRIES_SECTION}}', entriesSection);

    return template;
  }

  /**
   * Clear the template cache (useful for development)
   */
  static clearCache(): void {
    this.templateCache.clear();
  }
}
