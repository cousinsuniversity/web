(() => {
    const API_BASE =
        window.location.protocol === "file:" || window.location.port !== "8080"
            ? "http://localhost:8080"
            : "";

    const TOKEN_KEY = "cu_sis_token";
    const STUDENT_ID_KEY = "cu_sis_student_id";

    function formatPHP(amount) {
        const value = Number(amount || 0);
        return "PHP " + value.toLocaleString("en-PH", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }

    function escapeHtml(text) {
        return String(text ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function showBanner(el, type, message) {
        if (!el) return;
        el.className = "banner show " + type;
        el.textContent = message;
    }

    function hideBanner(el) {
        if (!el) return;
        el.className = "banner";
        el.textContent = "";
    }

    async function apiRequest(path, options = {}) {
        const headers = Object.assign(
            { "Content-Type": "application/json" },
            options.headers || {}
        );
        const token = sessionStorage.getItem(TOKEN_KEY);
        if (token) {
            headers["Authorization"] = "Bearer " + token;
        }
        const response = await fetch(API_BASE + path, {
            method: options.method || "GET",
            headers,
            body: options.body ? JSON.stringify(options.body) : undefined
        });

        let data = {};
        const text = await response.text();
        if (text) {
            try {
                data = JSON.parse(text);
            } catch {
                data = { error: text };
            }
        }
        if (!response.ok) {
            throw new Error(data.error || data.message || ("Request failed (" + response.status + ")"));
        }
        return data;
    }

    function initApplyPage() {
        const levelSelect = document.getElementById("appLevel");
        const yearSelect = document.getElementById("appYearLevel");
        const semSelect = document.getElementById("appSemester");
        const form = document.getElementById("applicationForm");
        const submitBtn = document.getElementById("submitAppBtn");
        const applyBanner = document.getElementById("applyStatusBanner");

        const statusForm = document.getElementById("statusForm");
        const trackRefInput = document.getElementById("trackRefInput");
        const trackBtn = document.getElementById("trackBtn");
        const trackErrorBanner = document.getElementById("trackErrorBanner");
        const trackResultBox = document.getElementById("trackResultBox");

        function syncTermDropdowns() {
            const isShs = levelSelect.value === "SHS";
            yearSelect.innerHTML = "";
            semSelect.innerHTML = "";

            const years = isShs ? [11, 12] : [1, 2, 3, 4];
            const sems = isShs ? [1, 2] : [1, 2, 3];

            years.forEach((y) => {
                const opt = document.createElement("option");
                opt.value = String(y);
                opt.textContent = isShs ? "Grade " + y : "Year " + y;
                yearSelect.appendChild(opt);
            });

            sems.forEach((s) => {
                const opt = document.createElement("option");
                opt.value = String(s);
                opt.textContent = "Semester " + s;
                semSelect.appendChild(opt);
            });
        }

        levelSelect.addEventListener("change", syncTermDropdowns);
        syncTermDropdowns();

        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            hideBanner(applyBanner);
            submitBtn.disabled = true;
            submitBtn.textContent = "Submitting Application...";

            const payload = {
                fullName: document.getElementById("appFullName").value.trim(),
                email: document.getElementById("appEmail").value.trim(),
                contactNo: document.getElementById("appContactNo").value.trim(),
                level: levelSelect.value,
                program: document.getElementById("appProgram").value.trim(),
                targetYearLevel: Number(yearSelect.value),
                targetSemester: Number(semSelect.value),
                targetSchoolYear: document.getElementById("appSchoolYear").value.trim(),
                previousSchool: document.getElementById("appPrevSchool").value.trim(),
                previousGradeAverage: document.getElementById("appGradeAvg").value.trim(),
                currentTermStatus: document.getElementById("appTermStatus").value,
                preferredPaymentPlan: document.getElementById("appPaymentPlan").value
            };

            try {
                const res = await apiRequest("/api/applications", {
                    method: "POST",
                    body: payload
                });
                const ref = res.applicationId || "";
                showBanner(
                    applyBanner,
                    "success",
                    "Application submitted successfully! Reference Number: " + ref + ". Keep this code to track your admission status. Once approved, your Letter of Acceptance and Student ID login will be emailed to " + payload.email + "."
                );
                trackRefInput.value = ref;
                form.reset();
                document.getElementById("appSchoolYear").value = "2026-2027";
                syncTermDropdowns();
            } catch (err) {
                showBanner(applyBanner, "error", err.message);
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = "Submit Online Application";
            }
        });

        statusForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            hideBanner(trackErrorBanner);
            trackResultBox.classList.remove("show");
            const ref = trackRefInput.value.trim();
            if (!ref) return;

            trackBtn.disabled = true;
            trackBtn.textContent = "Checking...";

            try {
                const data = await apiRequest("/api/applications/status?ref=" + encodeURIComponent(ref));
                document.getElementById("resAppId").textContent = data.applicationId || ref;
                document.getElementById("resFullName").textContent = data.fullName || "-";
                document.getElementById("resProgram").textContent =
                    (data.level || "-") + " - " + (data.program || "-") + " (Yr " + data.targetYearLevel + ", Sem " + data.targetSemester + ")";
                document.getElementById("resTermStatus").textContent = data.currentTermStatus || "-";

                const badge = document.getElementById("resDecisionBadge");
                const decision = data.admissionDecision || "Pending";
                badge.textContent = decision;
                badge.className = "badge " + decision.toLowerCase();

                document.getElementById("resStudentId").textContent =
                    data.generatedStudentId ? data.generatedStudentId : "Pending Approval";
                document.getElementById("resNotes").textContent =
                    data.conditionalNotes && data.conditionalNotes.trim()
                        ? data.conditionalNotes
                        : (decision === "Accepted" ? "Admitted. Sign in at Student SIS." : "No additional notes.");

                trackResultBox.classList.add("show");
            } catch (err) {
                showBanner(trackErrorBanner, "error", err.message);
            } finally {
                trackBtn.disabled = false;
                trackBtn.textContent = "Check Application Status";
            }
        });
    }

    function initPortalPage() {
        const loginSection = document.getElementById("loginSection");
        const sisSection = document.getElementById("sisSection");
        const loginForm = document.getElementById("loginForm");
        const loginBtn = document.getElementById("loginBtn");
        const loginMessage = document.getElementById("loginMessage");
        const logoutBtn = document.getElementById("logoutBtn");
        const refreshPortalBtn = document.getElementById("refreshPortalBtn");
        const tempPassNotice = document.getElementById("tempPassNotice");

        const tabButtons = document.querySelectorAll(".tab-btn");
        const tabPanels = document.querySelectorAll(".tab-panel");

        const enlistSelectedBtn = document.getElementById("enlistSelectedBtn");
        const enrollFeedback = document.getElementById("enrollFeedback");
        const planForm = document.getElementById("planForm");
        const planFeedback = document.getElementById("planFeedback");
        const gcashForm = document.getElementById("gcashForm");
        const gcashFeedback = document.getElementById("gcashFeedback");
        const passwordForm = document.getElementById("passwordForm");
        const passwordFeedback = document.getElementById("passwordFeedback");

        let currentOverview = null;

        function setAuthenticatedUI(isAuth) {
            loginSection.classList.toggle("hidden", isAuth);
            sisSection.classList.toggle("hidden", !isAuth);
        }

        function switchTab(tabName) {
            tabButtons.forEach((btn) => {
                btn.classList.toggle("active", btn.dataset.tab === tabName);
            });
            tabPanels.forEach((panel) => {
                panel.classList.toggle("hidden", panel.id !== "tab-" + tabName);
            });
        }

        tabButtons.forEach((btn) => {
            btn.addEventListener("click", () => switchTab(btn.dataset.tab));
        });

        function renderBadge(status) {
            const s = String(status || "");
            let cls = "info";
            if (s === "Passed" || s === "Verified" || s === "Fully Cleared" || s === "Active" || s === "Eligible") {
                cls = "ok";
            } else if (s === "Pending Verification" || s === "Partially Paid" || s === "Conditional" || s === "Enrolled") {
                cls = "warn";
            } else if (s === "Failed" || s === "Rejected" || s === "Dropped" || s === "Unpaid" || s === "Prerequisite Missing") {
                cls = "bad";
            }
            return '<span class="badge ' + cls + '">' + escapeHtml(s) + "</span>";
        }

        async function loadPortalData() {
            refreshPortalBtn.disabled = true;
            refreshPortalBtn.textContent = "Syncing...";
            try {
                const [overview, eligible] = await Promise.all([
                    apiRequest("/api/sis/overview"),
                    apiRequest("/api/sis/eligible-subjects")
                ]);
                currentOverview = overview;
                renderOverview(overview);
                renderEligibleSubjects(eligible.subjects || []);
            } catch (err) {
                if (err.message.toLowerCase().includes("unauthorized") || err.message.includes("401")) {
                    sessionStorage.removeItem(TOKEN_KEY);
                    sessionStorage.removeItem(STUDENT_ID_KEY);
                    setAuthenticatedUI(false);
                    showBanner(loginMessage, "error", "Session expired. Please sign in again.");
                } else {
                    showBanner(enrollFeedback, "error", err.message);
                }
            } finally {
                refreshPortalBtn.disabled = false;
                refreshPortalBtn.textContent = "Refresh Live Data";
            }
        }

        function renderOverview(data) {
            const st = data.student || {};
            const bill = data.assessment || {};
            const enrollments = data.enrollments || [];
            const payments = data.payments || [];

            document.getElementById("headerStudentName").textContent = st.fullName || "Student Portal";
            document.getElementById("headerStudentMeta").textContent =
                (st.studentId || "-") + " \u2022 " + (st.level || "-") + " " + (st.program || "-") + " \u2022 Year " + (st.yearLevel || "-") + ", Semester " + (st.currentSemester || "-");

            if (data.mustChangePassword) {
                showBanner(
                    tempPassNotice,
                    "info",
                    "You are currently signed in with a temporary password. Open the Account Security tab to set your personal password."
                );
            } else {
                hideBanner(tempPassNotice);
            }

            document.getElementById("profId").textContent = st.studentId || "-";
            document.getElementById("profLevel").textContent = st.level || "-";
            document.getElementById("profProgram").textContent = st.program || "-";
            document.getElementById("profTerm").textContent = "Year " + (st.yearLevel || "-") + " / Sem " + (st.currentSemester || "-");
            document.getElementById("profSY").textContent = data.schoolYear || "2026-2027";
            document.getElementById("profAccountStatus").innerHTML = renderBadge(data.accountStatus || st.status || "Active");

            document.getElementById("enrollLockNote").textContent =
                "Locked Profile: " + (st.level || "-") + " - " + (st.program || "-") + " (Year " + (st.yearLevel || "-") + ", Semester " + (st.currentSemester || "-") + "). Select your subjects below.";

            const currentTermEnrollments = enrollments.filter(
                (e) => e.schoolYear === (data.schoolYear || "2026-2027") && Number(e.semester) === Number(st.currentSemester)
            );
            const enrolledUnits = currentTermEnrollments
                .filter((e) => e.status === "Enrolled" || e.status === "Passed")
                .reduce((sum, e) => sum + Number(e.units || 0), 0);

            document.getElementById("kpiUnits").textContent = String(enrolledUnits);
            document.getElementById("kpiTotal").textContent = formatPHP(bill.totalAmount);
            document.getElementById("kpiPaid").textContent = formatPHP(bill.amountPaid);
            document.getElementById("kpiBalance").textContent = formatPHP(bill.remainingBalance);
            document.getElementById("kpiPlan").textContent = bill.paymentPlan || "Installment";

            document.getElementById("billTuition").textContent = formatPHP(bill.tuitionAmount);
            document.getElementById("billMisc").textContent = formatPHP(bill.miscAmount);
            document.getElementById("billOther").textContent = formatPHP(bill.otherFeesAmount);
            document.getElementById("billTotal").textContent = formatPHP(bill.totalAmount);
            document.getElementById("billPaid").textContent = formatPHP(bill.amountPaid);
            document.getElementById("billBalance").textContent = formatPHP(bill.remainingBalance);

            const planSelect = document.getElementById("sisPaymentPlan");
            if (bill.paymentPlan) {
                planSelect.value = bill.paymentPlan;
            }

            const overviewBody = document.getElementById("overviewEnrolledBody");
            overviewBody.innerHTML = currentTermEnrollments.length
                ? currentTermEnrollments.map((e) =>
                    "<tr>" +
                    "<td><strong>" + escapeHtml(e.subjectCode) + "</strong></td>" +
                    "<td>" + escapeHtml(e.subjectName) + "</td>" +
                    "<td>" + escapeHtml(e.units) + "</td>" +
                    "<td>" + escapeHtml(e.schoolYear) + "</td>" +
                    "<td>" + escapeHtml(e.semester) + "</td>" +
                    "<td>" + (e.grade == null ? "-" : Number(e.grade).toFixed(2)) + "</td>" +
                    "<td>" + renderBadge(e.status) + "</td>" +
                    "</tr>"
                ).join("")
                : '<tr><td colspan="7" style="color:var(--muted); text-align:center;">No subjects enrolled for this semester yet.</td></tr>';

            const gradesBody = document.getElementById("gradesBody");
            gradesBody.innerHTML = enrollments.length
                ? enrollments.map((e) =>
                    "<tr>" +
                    "<td>" + escapeHtml(e.schoolYear) + "</td>" +
                    "<td>" + escapeHtml(e.semester) + "</td>" +
                    "<td><strong>" + escapeHtml(e.subjectCode) + "</strong></td>" +
                    "<td>" + escapeHtml(e.subjectName) + "</td>" +
                    "<td>" + escapeHtml(e.units) + "</td>" +
                    "<td>" + (e.grade == null ? "-" : Number(e.grade).toFixed(2)) + "</td>" +
                    "<td>" + renderBadge(e.status) + "</td>" +
                    "</tr>"
                ).join("")
                : '<tr><td colspan="7" style="color:var(--muted); text-align:center;">No academic records yet.</td></tr>';

            const paymentsBody = document.getElementById("paymentsBody");
            paymentsBody.innerHTML = payments.length
                ? payments.map((p) =>
                    "<tr>" +
                    "<td><strong>" + escapeHtml(p.orNumber || "Pending OR") + "</strong></td>" +
                    "<td>" + escapeHtml(p.gcashRefNo) + "</td>" +
                    "<td>" + escapeHtml(p.paymentPeriod) + "</td>" +
                    "<td>" + formatPHP(p.amountPaid) + "</td>" +
                    "<td>" + renderBadge(p.paymentStatus) + "</td>" +
                    "<td>" + escapeHtml(p.recordedAt) + "</td>" +
                    "</tr>"
                ).join("")
                : '<tr><td colspan="6" style="color:var(--muted); text-align:center;">No GCash payments submitted yet.</td></tr>';
        }

        function renderEligibleSubjects(subjects) {
            const body = document.getElementById("eligibleSubjectsBody");
            if (!subjects.length) {
                body.innerHTML = '<tr><td colspan="8" style="color:var(--muted); text-align:center;">No subjects configured for your locked academic profile.</td></tr>';
                return;
            }
            body.innerHTML = subjects.map((s) => {
                let statusText = "Eligible";
                let disabled = false;
                if (s.alreadyPassed) {
                    statusText = "Passed";
                    disabled = true;
                } else if (s.alreadyEnrolled) {
                    statusText = "Enrolled";
                    disabled = true;
                } else if (!s.prereqMet) {
                    statusText = "Prerequisite Missing";
                    disabled = true;
                }
                const preLabel = s.prerequisiteCode ? escapeHtml(s.prerequisiteCode) : "None";
                return (
                    "<tr>" +
                    '<td><input type="checkbox" class="subject-check" value="' + escapeHtml(s.subjectCode) + '"' + (disabled ? " disabled" : "") + "></td>" +
                    "<td><strong>" + escapeHtml(s.subjectCode) + "</strong></td>" +
                    "<td>" + escapeHtml(s.subjectName) + "</td>" +
                    "<td>" + escapeHtml(s.yearLevel) + "</td>" +
                    "<td>" + escapeHtml(s.semester) + "</td>" +
                    "<td>" + escapeHtml(s.units) + "</td>" +
                    "<td>" + preLabel + "</td>" +
                    "<td>" + renderBadge(statusText) + "</td>" +
                    "</tr>"
                );
            }).join("");
        }

        loginForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            hideBanner(loginMessage);
            loginBtn.disabled = true;
            loginBtn.textContent = "Signing In...";

            const studentId = document.getElementById("loginStudentId").value.trim();
            const password = document.getElementById("loginPassword").value;

            try {
                const res = await apiRequest("/api/auth/login", {
                    method: "POST",
                    body: { studentId, password }
                });
                sessionStorage.setItem(TOKEN_KEY, res.token);
                sessionStorage.setItem(STUDENT_ID_KEY, res.studentId || studentId);
                document.getElementById("loginPassword").value = "";
                setAuthenticatedUI(true);
                switchTab("overview");
                await loadPortalData();
            } catch (err) {
                showBanner(loginMessage, "error", err.message);
            } finally {
                loginBtn.disabled = false;
                loginBtn.textContent = "Sign In to SIS";
            }
        });

        logoutBtn.addEventListener("click", () => {
            sessionStorage.removeItem(TOKEN_KEY);
            sessionStorage.removeItem(STUDENT_ID_KEY);
            currentOverview = null;
            setAuthenticatedUI(false);
            hideBanner(loginMessage);
        });

        refreshPortalBtn.addEventListener("click", loadPortalData);

        enlistSelectedBtn.addEventListener("click", async () => {
            hideBanner(enrollFeedback);
            const checked = Array.from(document.querySelectorAll(".subject-check:checked")).map((cb) => cb.value);
            if (!checked.length) {
                showBanner(enrollFeedback, "error", "Select at least one eligible subject before enrolling.");
                return;
            }
            enlistSelectedBtn.disabled = true;
            enlistSelectedBtn.textContent = "Enrolling...";
            try {
                const res = await apiRequest("/api/sis/enroll", {
                    method: "POST",
                    body: {
                        subjectCodes: checked,
                        schoolYear: currentOverview ? currentOverview.schoolYear : "2026-2027"
                    }
                });
                showBanner(enrollFeedback, "success", res.message || "Selected subjects enrolled successfully.");
                await loadPortalData();
            } catch (err) {
                showBanner(enrollFeedback, "error", err.message);
            } finally {
                enlistSelectedBtn.disabled = false;
                enlistSelectedBtn.textContent = "Enroll Selected Subjects";
            }
        });

        planForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            hideBanner(planFeedback);
            const saveBtn = document.getElementById("savePlanBtn");
            saveBtn.disabled = true;
            try {
                const paymentPlan = document.getElementById("sisPaymentPlan").value;
                const res = await apiRequest("/api/sis/payment-plan", {
                    method: "POST",
                    body: {
                        paymentPlan,
                        schoolYear: currentOverview ? currentOverview.schoolYear : "2026-2027"
                    }
                });
                showBanner(planFeedback, "success", res.message || "Payment option updated.");
                await loadPortalData();
            } catch (err) {
                showBanner(planFeedback, "error", err.message);
            } finally {
                saveBtn.disabled = false;
            }
        });

        gcashForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            hideBanner(gcashFeedback);
            const refNo = document.getElementById("gcashRefNo").value.trim();
            const senderName = document.getElementById("gcashSenderName").value.trim();
            const senderNumber = document.getElementById("gcashSenderNumber").value.trim();
            const paymentPeriod = document.getElementById("gcashPeriod").value;
            const amountPaid = Number(document.getElementById("gcashAmount").value);

            if (!/^\d{13}$/.test(refNo)) {
                showBanner(gcashFeedback, "error", "GCash Reference Number must be exactly 13 digits.");
                return;
            }
            if (!(amountPaid > 0)) {
                showBanner(gcashFeedback, "error", "Amount paid must be greater than zero.");
                return;
            }

            const submitBtn = document.getElementById("submitGcashBtn");
            submitBtn.disabled = true;
            submitBtn.textContent = "Submitting GCash Payment...";
            try {
                const res = await apiRequest("/api/sis/payments", {
                    method: "POST",
                    body: {
                        schoolYear: currentOverview ? currentOverview.schoolYear : "2026-2027",
                        gcashRefNo: refNo,
                        gcashSenderName: senderName,
                        gcashSenderNumber: senderNumber,
                        paymentPeriod,
                        amountPaid
                    }
                });
                showBanner(gcashFeedback, "success", res.message || "GCash payment submitted for Cashier verification.");
                gcashForm.reset();
                await loadPortalData();
            } catch (err) {
                showBanner(gcashFeedback, "error", err.message);
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = "Submit GCash Payment";
            }
        });

        passwordForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            hideBanner(passwordFeedback);
            const currentPassword = document.getElementById("currentPassword").value;
            const newPassword = document.getElementById("newPassword").value;
            const confirmPassword = document.getElementById("confirmPassword").value;

            if (newPassword !== confirmPassword) {
                showBanner(passwordFeedback, "error", "New password and confirmation do not match.");
                return;
            }

            const btn = document.getElementById("savePasswordBtn");
            btn.disabled = true;
            try {
                const res = await apiRequest("/api/auth/change-password", {
                    method: "POST",
                    body: { currentPassword, newPassword }
                });
                showBanner(passwordFeedback, "success", res.message || "Password updated successfully.");
                passwordForm.reset();
                await loadPortalData();
            } catch (err) {
                showBanner(passwordFeedback, "error", err.message);
            } finally {
                btn.disabled = false;
            }
        });

        if (sessionStorage.getItem(TOKEN_KEY)) {
            setAuthenticatedUI(true);
            loadPortalData();
        } else {
            setAuthenticatedUI(false);
        }
    }

    document.addEventListener("DOMContentLoaded", () => {
        const page = document.body.dataset.page;
        if (page === "apply") {
            initApplyPage();
        } else if (page === "portal") {
            initPortalPage();
        }
    });
})();
