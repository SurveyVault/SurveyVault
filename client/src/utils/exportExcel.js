import * as XLSX from 'xlsx';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

/**
 * Reusable utility to export an array of JSON objects to an Excel (.xlsx) file.
 * 
 * @param {Array<Object>} data - The array of objects to export.
 * @param {string} filename - The name of the file to save (e.g. 'transactions_2024').
 * @param {string} sheetName - The name of the sheet inside the workbook.
 */
export const exportToExcel = async (data, filename = 'export', sheetName = 'Sheet1') => {
  if (!data || data.length === 0) {
    alert("No data available to export.");
    return;
  }

  // Create a new workbook
  const workbook = XLSX.utils.book_new();

  // Convert JSON to worksheet
  const worksheet = XLSX.utils.json_to_sheet(data);

  // Append worksheet to workbook
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

  if (Capacitor.isNativePlatform()) {
    try {
      // Write to base64 string
      const base64 = XLSX.write(workbook, { type: 'base64', bookType: 'xlsx' });
      
      const fileNameStr = `${filename}_${Date.now()}.xlsx`;
      
      // Save file to native filesystem
      const savedFile = await Filesystem.writeFile({
        path: fileNameStr,
        data: base64,
        directory: Directory.Cache
      });

      // Share or open the file
      await Share.share({
        title: 'Export Data',
        url: savedFile.uri,
        dialogTitle: 'Share or Save Excel File'
      });
    } catch (error) {
      console.error('Error saving Excel natively:', error);
      alert('Failed to save or share Excel file.');
    }
  } else {
    // Generate Excel file and trigger download for web
    XLSX.writeFile(workbook, `${filename}.xlsx`);
  }
};
