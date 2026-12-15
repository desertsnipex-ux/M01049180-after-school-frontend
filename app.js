// Automatically use localhost during local testing, and Render.com when hosted on GitHub Pages
const isLocalHost =
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1" ||
    window.location.protocol === "file:";

const SERVER_URL = isLocalHost
    ? "http://localhost:3000"
    : "https://m01049180-after-school.onrender.com";

const CART_STORAGE_KEY = "afterSchoolCart_M01049180";

function loadCartFromStorage() {
    try {
        const saved = sessionStorage.getItem(CART_STORAGE_KEY);
        const parsed = saved ? JSON.parse(saved) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
        return [];
    }
}

function saveCartToStorage(cart) {
    try {
        sessionStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch (error) {
        console.error("Could not save cart to sessionStorage:", error);
    }
}

const appElement = document.getElementById("app");
const currentPage = appElement ? appElement.getAttribute("data-page") : "lessons";

const { createApp } = Vue;

const afterSchoolApp = createApp({
    data() {
        return {
            sitename: "After-School Lessons Hub",
            currentPage: currentPage,
            lessons: [],
            teachers: [],
            cart: loadCartFromStorage(),
            sortBy: "topic",
            sortOrder: "asc",
            searchQuery: "",
            selectedTeacherId: "all",
            order: {
                name: "",
                phone: ""
            },
            isLoading: true,
            isSubmitting: false,
            confirmationMessage: "",
            errorMessage: ""
        };
    },

    // Lifecycle hook (Workshop 4): fetch lessons (and teachers on the lessons page)
    created() {
        this.fetchLessons();
        if (this.currentPage === "lessons") {
            this.fetchTeachers();
        }
    },

    // Watcher (Workshop 4): call Back-End search endpoint whenever searchQuery changes
    watch: {
        searchQuery() {
            if (this.currentPage === "lessons") {
                this.searchLessons();
            }
        }
    },

    computed: {
        // Total number of lesson spaces currently in the cart
        cartItemCount() {
            return this.cart.length;
        },

        // Total spaces remaining across the currently displayed lessons
        totalSpacesLeft() {
            return this.lessons.reduce(function (sum, lesson) {
                return sum + Number(lesson.space || 0);
            }, 0);
        },

        // Sort lessons by selected attribute and order (Workshop 3)
        sortedLessons() {
            const lessonsCopy = [...this.lessons];
            const attribute = this.sortBy;
            const direction = this.sortOrder === "asc" ? 1 : -1;

            lessonsCopy.sort(function (a, b) {
                if (attribute === "price" || attribute === "space") {
                    return (Number(a[attribute]) - Number(b[attribute])) * direction;
                }

                const valA = String(a[attribute] || "").toLowerCase();
                const valB = String(b[attribute] || "").toLowerCase();
                if (valA > valB) return 1 * direction;
                if (valA < valB) return -1 * direction;
                return 0;
            });

            return lessonsCopy;
        },

        // Group cart items by lesson ID for display on cart.html
        cartSummary() {
            const grouped = {};
            for (const item of this.cart) {
                if (!grouped[item._id]) {
                    grouped[item._id] = {
                        _id: item._id,
                        topic: item.topic,
                        location: item.location,
                        price: item.price,
                        icon: item.icon,
                        quantity: 0
                    };
                }
                grouped[item._id].quantity += 1;
            }
            return Object.values(grouped);
        },

        // Total cost of all spaces in the cart
        cartTotalPrice() {
            return this.cart.reduce(function (sum, item) {
                return sum + Number(item.price);
            }, 0);
        },

        // JavaScript RegEx validation: Name must be letters only (spaces allowed between words)
        isNameValid() {
            const nameRegex = /^[A-Za-z]+(?:\s[A-Za-z]+)*$/;
            return nameRegex.test(this.order.name.trim());
        },

        // JavaScript RegEx validation: Phone must be numbers only
        isPhoneValid() {
            const phoneRegex = /^[0-9]+$/;
            return phoneRegex.test(this.order.phone.trim());
        },

        // Enable Checkout button only when Name, Phone, and Cart are valid
        canCheckout() {
            return (
                this.isNameValid &&
                this.isPhoneValid &&
                this.cart.length > 0 &&
                !this.isSubmitting
            );
        }
    },

    methods: {
        // Navigate between index.html (Lessons) and cart.html (Shopping Cart)
        openCartPage() {
            if (this.cart.length === 0) {
                return;
            }
            saveCartToStorage(this.cart);
            window.location.href = "cart.html";
        },

        openLessonsPage() {
            saveCartToStorage(this.cart);
            window.location.href = "index.html";
        },

        // Build full image URL pointing to the Express static middleware (Workshop 5)
        imageAddress(lesson) {
            return SERVER_URL + "/" + lesson.image;
        },

        // Keep displayed lesson spaces accurate with items saved in the cart
        syncSpacesWithCart(fetchedLessons) {
            const cartCounts = {};
            for (const item of this.cart) {
                cartCounts[item._id] = (cartCounts[item._id] || 0) + 1;
            }

            return fetchedLessons.map(function (lesson) {
                const inCart = cartCounts[lesson._id] || 0;
                return {
                    ...lesson,
                    space: Math.max(0, Number(lesson.space) - inCart)
                };
            });
        },

        // GET /lessons (Workshop 4 & 7)
        async fetchLessons() {
            this.isLoading = true;
            this.errorMessage = "";
            try {
                const response = await fetch(SERVER_URL + "/lessons");
                if (!response.ok) {
                    throw new Error("Server returned status " + response.status);
                }
                const data = await response.json();
                this.lessons = this.syncSpacesWithCart(data);
            } catch (error) {
                console.error("Failed to fetch lessons:", error);
                this.errorMessage = "Could not load lessons from the server.";
            } finally {
                this.isLoading = false;
            }
        },

        // [Challenge] GET /teachers
        async fetchTeachers() {
            try {
                const response = await fetch(SERVER_URL + "/teachers");
                if (response.ok) {
                    this.teachers = await response.json();
                }
            } catch (error) {
                console.error("Failed to fetch teachers:", error);
            }
        },

        // [Challenge] GET /search?q=...
        async searchLessons() {
            this.errorMessage = "";
            const query = this.searchQuery.trim();

            if (!query) {
                return this.filterByTeacher();
            }

            try {
                this.selectedTeacherId = "all";
                const url = SERVER_URL + "/search?q=" + encodeURIComponent(query);
                const response = await fetch(url);
                if (!response.ok) {
                    throw new Error("Search failed with status " + response.status);
                }
                const data = await response.json();
                this.lessons = this.syncSpacesWithCart(data);
            } catch (error) {
                console.error("Search error:", error);
                this.errorMessage = "Search request failed.";
            }
        },

        clearSearch() {
            this.searchQuery = "";
        },

        resetFilters() {
            this.searchQuery = "";
            this.selectedTeacherId = "all";
            this.fetchLessons();
        },

        // [Challenge] GET /teachers/:id/lessons
        async filterByTeacher() {
            this.errorMessage = "";
            if (this.selectedTeacherId === "all") {
                return this.fetchLessons();
            }

            this.isLoading = true;
            try {
                const url =
                    SERVER_URL +
                    "/teachers/" +
                    encodeURIComponent(this.selectedTeacherId) +
                    "/lessons";
                const response = await fetch(url);
                if (!response.ok) {
                    throw new Error("Teacher filter failed with status " + response.status);
                }
                const data = await response.json();
                this.lessons = this.syncSpacesWithCart(data);
            } catch (error) {
                console.error("Teacher filter error:", error);
                this.errorMessage = "Could not load lessons for the selected teacher.";
            } finally {
                this.isLoading = false;
            }
        },

        // Check if lesson has spaces left
        canAddToCart(lesson) {
            return lesson.space > 0;
        },

        // Add 1 space of a lesson to the cart, reduce available space by 1, and save to sessionStorage
        addToCart(lesson) {
            if (!this.canAddToCart(lesson)) {
                return;
            }
            lesson.space -= 1;
            this.cart.push({
                _id: lesson._id,
                topic: lesson.topic,
                location: lesson.location,
                price: lesson.price,
                icon: lesson.icon
            });
            saveCartToStorage(this.cart);
        },

        // Remove 1 space of a lesson from the cart, save to sessionStorage, and restore space
        removeFromCart(lessonId) {
            const index = this.cart.findIndex(function (item) {
                return item._id === lessonId;
            });

            if (index !== -1) {
                this.cart.splice(index, 1);
                saveCartToStorage(this.cart);

                const matchingLesson = this.lessons.find(function (l) {
                    return l._id === lessonId;
                });
                if (matchingLesson) {
                    matchingLesson.space += 1;
                }
            }
        },

        // Submit order: POST /orders + PUT /lessons/:id for each ordered lesson (Workshop 7)
        async submitOrder() {
            if (!this.canCheckout) {
                return;
            }

            this.isSubmitting = true;
            this.errorMessage = "";

            try {
                // Ensure we have latest lesson spaces from server before calculating remaining spaces
                if (this.lessons.length === 0) {
                    await this.fetchLessons();
                }

                const itemsSummary = this.cartSummary.map(function (item) {
                    return {
                        lessonId: item._id,
                        topic: item.topic,
                        spaces: item.quantity
                    };
                });

                const orderPayload = {
                    name: this.order.name.trim(),
                    phone: this.order.phone.trim(),
                    lessonIDs: itemsSummary.map(function (item) {
                        return item.lessonId;
                    }),
                    spaces: this.cart.length,
                    items: itemsSummary
                };

                // 1. Save new order (POST /orders)
                const postResponse = await fetch(SERVER_URL + "/orders", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(orderPayload)
                });

                if (!postResponse.ok) {
                    throw new Error("Failed to save order");
                }

                // 2. Update remaining spaces for each lesson in MongoDB (PUT /lessons/:id)
                for (const item of itemsSummary) {
                    const lessonInList = this.lessons.find(function (l) {
                        return l._id === item.lessonId;
                    });
                    if (lessonInList) {
                        const putResponse = await fetch(
                            SERVER_URL + "/lessons/" + lessonInList._id,
                            {
                                method: "PUT",
                                headers: {
                                    "Content-Type": "application/json"
                                },
                                body: JSON.stringify({
                                    space: lessonInList.space
                                })
                            }
                        );

                        if (!putResponse.ok) {
                            throw new Error("Failed to update lesson spaces");
                        }
                    }
                }

                const orderedSpaces = this.cart.length;
                const customerName = this.order.name.trim();

                // Clear cart & storage and show confirmation on cart.html
                this.cart = [];
                saveCartToStorage(this.cart);
                this.order.name = "";
                this.order.phone = "";
                this.confirmationMessage =
                    "Thank you, " +
                    customerName +
                    "! Your booking for " +
                    orderedSpaces +
                    " lesson space(s) has been confirmed.";

                await this.fetchLessons();
            } catch (error) {
                console.error("Checkout error:", error);
                this.errorMessage = "Checkout failed. Please try again.";
            } finally {
                this.isSubmitting = false;
            }
        }
    }
});

afterSchoolApp.mount("#app");
