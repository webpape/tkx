@ParameterizedTest
@MethodSource("computeTotalCases")
void testComputeTotal(double subtotal, double taxRate, double discount, double expected) {
    assertEquals(expected, computeTotal(subtotal, taxRate, discount));
}

static Stream<Arguments> computeTotalCases() {
    return Stream.of(
        Arguments.of(100, 0.15, 0, 115),
        Arguments.of(50, 0, 0, 50),
        Arguments.of(100, 0.15, 20, 92),
        Arguments.of(80, 0.15, 100, 0),
        Arguments.of(0, 0.15, 0, 0),
        Arguments.of(33.33, 0.1, 3.33, 33)
    );
}

@ParameterizedTest
@MethodSource("canTransitionCases")
void testCanTransition(String from, String to, boolean expected) {
    assertEquals(expected, canTransition(from, to));
}

static Stream<Arguments> canTransitionCases() {
    return Stream.of(
        Arguments.of("Draft", "Pending", true),
        Arguments.of("Draft", "Cancelled", true),
        Arguments.of("Draft", "Shipped", false),
        Arguments.of("Shipped", "Cancelled", false),
        Arguments.of("Cancelled", "Paid", false)
    );
}
