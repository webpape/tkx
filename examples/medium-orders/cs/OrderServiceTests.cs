[Theory]
[InlineData(100, 0.15, 0, 115)]
[InlineData(50, 0, 0, 50)]
[InlineData(100, 0.15, 20, 92)]
[InlineData(80, 0.15, 100, 0)]
[InlineData(0, 0.15, 0, 0)]
[InlineData(33.33, 0.1, 3.33, 33)]
public void ComputeTotal_ReturnsExpected(double subtotal, double taxRate, double discount, double expected)
{
    Assert.Equal(expected, computeTotal(subtotal, taxRate, discount));
}

[Theory]
[InlineData("Draft", "Pending", true)]
[InlineData("Draft", "Cancelled", true)]
[InlineData("Draft", "Shipped", false)]
[InlineData("Shipped", "Cancelled", false)]
[InlineData("Cancelled", "Paid", false)]
public void CanTransition_ReturnsExpected(string from, string to, bool expected)
{
    Assert.Equal(expected, canTransition(from, to));
}
