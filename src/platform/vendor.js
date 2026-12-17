// Third-party libraries used for PDF / image export. The single-file version loaded these from a CDN
// as globals; here they come from npm and are exposed under the same global names.
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

window.html2canvas = html2canvas;
window.jspdf = { jsPDF };
